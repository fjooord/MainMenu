/**
 * Where the window's renderer comes from. A packaged app copies its runtime
 * (server.mjs and the built single-page app in web/) into userData, starts
 * `server.mjs` on a free port and waits for it. Development points at the
 * Vite dev server, which serves the app and the API.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { get } from 'node:http'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Data, Duration, Effect, Schedule } from 'effect'
import type { MainEnvShape } from './env.mjs'

export interface RuntimeController {
  readonly url: string
  readonly workspacePath: string | null
  readonly stop: Effect.Effect<void>
}

/** A step of the packaged runtime start failed. */
export class RuntimeStartFailed extends Data.TaggedError('RuntimeStartFailed')<{
  readonly step: string
  readonly message: string
  readonly cause: unknown
}> {}

/** The local app server did not answer in time. */
export class ServerStartTimeout extends Data.TaggedError('ServerStartTimeout')<{
  readonly url: string
  readonly message: string
}> {}

const fsStep = <A,>(step: string, run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) =>
      new RuntimeStartFailed({ step, message: `${step}: ${cause instanceof Error ? cause.message : String(cause)}`, cause }),
  })

export function rendererUrlFromOrigin(env: MainEnvShape, origin: string) {
  return new URL(env.startPath, origin).toString()
}

const getFreePort = Effect.callback<number, RuntimeStartFailed>((resume) => {
  const server = createServer()
  const fail = (cause: unknown) =>
    resume(Effect.fail(new RuntimeStartFailed({ step: 'allocate a local port', message: 'Unable to allocate local port', cause })))
  server.on('error', fail)
  server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    if (!address || typeof address === 'string') {
      server.close(() => fail(address))
      return
    }
    const { port } = address
    server.close(() => resume(Effect.succeed(port)))
  })
})

/** True when the server answers with a status below 500. */
export const probe = (url: string) =>
  Effect.callback<boolean>((resume) => {
    const request = get(url, (response) => {
      response.resume()
      resume(Effect.succeed(Boolean(response.statusCode && response.statusCode >= 200 && response.statusCode < 500)))
    })
    request.setTimeout(1000, () => {
      request.destroy()
      resume(Effect.succeed(false))
    })
    request.on('error', () => resume(Effect.succeed(false)))
  })

export const waitForServer = (url: string, timeout: Duration.Input = Duration.seconds(30)) =>
  probe(url).pipe(
    Effect.repeat({ until: (up) => up, schedule: Schedule.spaced(Duration.millis(250)) }),
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () =>
        Effect.fail(new ServerStartTimeout({ url, message: `Timed out waiting for the local app server at ${url}` })),
    }),
    Effect.asVoid,
  )

const ensureSeededDirectory = (source: string, target: string) =>
  Effect.tryPromise(() => fs.access(target)).pipe(
    Effect.catch(() =>
      Effect.andThen(
        fsStep('create the seed folder', () => fs.mkdir(path.dirname(target), { recursive: true })),
        fsStep('copy the seed', () => fs.cp(source, target, { recursive: true })),
      ),
    ),
  )

function appendServerLog(logPath: string, prefix: string, chunk: Buffer) {
  const text = chunk
    .toString('utf-8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => `${prefix} ${line}\n`)
    .join('')
  // A lost log line must not stop the server, so a failed append is dropped.
  if (text) void fs.appendFile(logPath, text, 'utf-8').catch(() => undefined)
}

function stopChild(child: ChildProcess) {
  if (child.killed) return
  child.kill()
}

export interface PackagedPaths {
  readonly resourcesPath: string
  readonly userData: string
  readonly version: string
  readonly execPath: string
  /** The parent's environment, which the app server inherits. */
  readonly parentEnv: NodeJS.ProcessEnv
}

export const createPackagedRuntime = Effect.fn('createPackagedRuntime')(function* (
  env: MainEnvShape,
  paths: PackagedPaths,
) {
  const resourcesRuntime = path.join(paths.resourcesPath, 'web-runtime')
  const sourceRuntime = path.join(resourcesRuntime, 'runtime')
  const seedRoot = path.join(resourcesRuntime, 'seed')
  const runtimeRoot = path.join(paths.userData, 'runtime')
  const runtimeDir = path.join(runtimeRoot, paths.version)
  const workspacePath = path.join(paths.userData, 'workspace')
  const logPath = path.join(paths.userData, 'app-server.log')

  yield* fsStep('clear the old runtime', () => fs.rm(runtimeDir, { recursive: true, force: true }))
  yield* fsStep('create the runtime folder', () => fs.mkdir(runtimeRoot, { recursive: true }))
  yield* fsStep('copy the runtime', () => fs.cp(sourceRuntime, runtimeDir, { recursive: true }))
  yield* fsStep('create the workspace', () => fs.mkdir(workspacePath, { recursive: true }))
  yield* ensureSeededDirectory(
    path.join(seedRoot, 'workspace.catalog.example.json'),
    path.join(workspacePath, 'workspace.catalog.example.json'),
  )
  yield* fsStep('start the server log', () =>
    fs.writeFile(logPath, `[${new Date().toISOString()}] Starting the Main Menu app server\n`, 'utf-8'),
  )

  const port = yield* getFreePort
  const origin = `http://127.0.0.1:${port}`
  const child = yield* Effect.try({
    try: () =>
      spawn(paths.execPath, ['server.mjs'], {
        cwd: runtimeDir,
        env: {
          ...paths.parentEnv,
          ELECTRON_RUN_AS_NODE: '1',
          HOSTNAME: '127.0.0.1',
          NODE_ENV: 'production',
          PORT: String(port),
          SCENE_ENGINE_WORKSPACE_CATALOG: path.join(workspacePath, 'workspace.catalog.json'),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    catch: (cause) => new RuntimeStartFailed({ step: 'spawn the app server', message: String(cause), cause }),
  })

  child.stdout.on('data', (chunk: Buffer) => appendServerLog(logPath, '[stdout]', chunk))
  child.stderr.on('data', (chunk: Buffer) => appendServerLog(logPath, '[stderr]', chunk))

  yield* waitForServer(origin).pipe(Effect.onError(() => Effect.sync(() => stopChild(child))))

  return {
    url: rendererUrlFromOrigin(env, origin),
    workspacePath,
    stop: Effect.sync(() => stopChild(child)),
  } satisfies RuntimeController
})

export function createDevelopmentRuntime(env: MainEnvShape, appRoot: string): RuntimeController {
  return {
    url: env.rendererUrl ?? rendererUrlFromOrigin(env, env.devServerUrl),
    workspacePath: appRoot,
    stop: Effect.void,
  }
}
