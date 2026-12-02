/**
 * Runs the built app in Chromium, for the Mounts that only a browser runs.
 * Vite builds the app once per test process into a temporary folder.
 * Playwright serves that build and the test's /api answers at one localhost
 * origin. Nothing listens on the port: the interceptor answers every request.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { Data, Effect } from 'effect'
import { chromium, type Page } from 'playwright'

/** Vite could not build the app. */
class BuildFailed extends Data.TaggedError('BuildFailed')<{ readonly message: string }> {}

const origin = 'http://localhost:4143'
const appDir = join(import.meta.dirname, '../..')

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
}

const failed = (cause: unknown) => new BuildFailed({ message: String(cause) })

/** Builds the app with Vite into a new temporary folder, removed when the process exits. */
const buildApp = Effect.gen(function* () {
  const outDir = yield* Effect.tryPromise({ try: () => mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'scene-engine-browser-')), catch: failed })
  const { code, stderr } = yield* Effect.tryPromise({
    try: () =>
      new Promise<{ readonly code: number | null; readonly stderr: string }>((resolve, reject) => {
        const vite = spawn('bun', ['--bun', 'node_modules/.bin/vite', 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'], { cwd: appDir })
        let stderr = ''
        vite.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
        vite.on('error', reject)
        vite.on('close', (code) => resolve({ code, stderr }))
      }),
    catch: failed,
  })
  if (code !== 0) return yield* new BuildFailed({ message: `vite build exited ${code}: ${stderr}` })
  process.once('exit', () => void rm(outDir, { recursive: true, force: true }))
  return outDir
})

/** The folder of this process's one app build. */
let built: Promise<string> | undefined
const appBuild = () => (built ??= Effect.runPromise(buildApp))

/** Asserts that `actual` is `expected` to `digits` decimal places. */
export const assertCloseTo = (actual: number, expected: number, digits: number) =>
  assert.ok(Math.abs(actual - expected) < 10 ** -digits / 2, `${actual} is not ${expected} to ${digits} decimal places`)

/** One /api answer: a JSON value, or a status and a body. */
export type Answer = { readonly json: unknown } | { readonly status: number; readonly body?: string; readonly contentType?: string }

/** Every request the page sent, as METHOD path?search. */
export interface Harness {
  readonly page: Page
  readonly requests: ReadonlyArray<string>
}

/**
 * Opens `path` in the built app and runs `run`. `api` answers a request by
 * its path and search (`/api/scenes/title?project=demo`), or by its path
 * alone. Any other /api request gets a 404, and any other path the build.
 * `before` runs before the page loads, such as to add an init script. An
 * error on the page fails the test.
 */
export async function withApp(
  path: string,
  api: Readonly<Record<string, Answer>>,
  run: (harness: Harness) => Promise<void>,
  options: { readonly before?: (page: Page) => Promise<unknown> } = {},
) {
  const outDir = await appBuild()
  const browser = await chromium.launch()
  const requests: Array<string> = []
  const errors: Array<Error> = []
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    // Fail a wait well inside the test's own timeout, so the failure names what it waited for.
    page.setDefaultTimeout(10_000)
    page.on('pageerror', (error) => errors.push(error))
    await page.route('**/*', async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      requests.push(`${request.method()} ${url.pathname}${url.search}`)
      const answer = api[`${url.pathname}${url.search}`] ?? api[url.pathname]
      if (answer !== undefined || url.pathname.startsWith('/api/')) {
        if (answer === undefined) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: 'Not found' }) })
        return 'json' in answer
          ? route.fulfill({ contentType: 'application/json', body: JSON.stringify(answer.json) })
          : route.fulfill({ status: answer.status, contentType: answer.contentType ?? 'text/plain', body: answer.body ?? '' })
      }
      const file = normalize(join(outDir, url.pathname))
      const asset = file.startsWith(outDir) && extname(file) !== '' ? await readFile(file).catch(() => undefined) : undefined
      if (asset !== undefined) return route.fulfill({ contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: asset })
      if (extname(url.pathname) !== '') return route.fulfill({ status: 404, body: '' })
      return route.fulfill({ contentType: 'text/html', body: await readFile(join(outDir, 'index.html')) })
    })
    await options.before?.(page)
    await page.goto(origin + path)
    await run({ page, requests })
    assert.deepStrictEqual(errors.map(String), [])
  } finally {
    await browser.close()
  }
}
