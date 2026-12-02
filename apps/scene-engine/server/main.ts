/**
 * The production server: the API and the built single-page app on one
 * port. Bun runs it from source (`npm start`), and the desktop app runs its
 * bundle (desktop/dist-web/runtime/server.mjs) with Electron's Node.
 *
 * PORT and HOSTNAME pick the address (default 127.0.0.1:3000).
 * SCENE_ENGINE_WEB_DIR names the built app folder (default ../dist, or
 * ./web next to the bundle).
 */
import { existsSync } from 'node:fs'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Config, Data, Effect, Layer } from 'effect'
import { handle } from './app'

/** The server could not listen on its address. */
class ListenFailed extends Data.TaggedError('ListenFailed')<{ readonly message: string }> {}

const here = path.dirname(fileURLToPath(import.meta.url))

const defaultWebDir = () => {
  const bundled = path.join(here, 'web')
  return existsSync(path.join(bundled, 'index.html')) ? bundled : path.resolve(here, '../dist')
}

const ServerOptions = Config.all({
  port: Config.Port('PORT').pipe(Config.withDefault(3000)),
  host: Config.String('HOSTNAME').pipe(Config.withDefault('127.0.0.1')),
  webDir: Config.String('SCENE_ENGINE_WEB_DIR').pipe(Config.withDefault(defaultWebDir())),
})

const readBody = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const chunks: Array<Buffer> = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

const toRequest = async (req: IncomingMessage, origin: string): Promise<Request> => {
  const headers = new Headers()
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) for (const item of value) headers.append(name, item)
    else if (value !== undefined) headers.set(name, value)
  }
  const method = req.method ?? 'GET'
  const body = method === 'GET' || method === 'HEAD' ? undefined : new Uint8Array(await readBody(req))
  return new Request(new URL(req.url ?? '/', origin), { method, headers, ...(body === undefined ? {} : { body }) })
}

const send = async (res: ServerResponse, response: Response, head: boolean) => {
  res.statusCode = response.status
  response.headers.forEach((value, name) => res.setHeader(name, value))
  if (head || response.body === null) return void res.end()
  res.end(Buffer.from(await response.arrayBuffer()))
}

const ServerLive = Layer.effectDiscard(
  Effect.gen(function* () {
    const options = yield* ServerOptions
    const origin = `http://${options.host}:${options.port}`
    const server = createServer((req, res) => {
      toRequest(req, origin)
        .then((request) => handle(request, { webDir: options.webDir }))
        .then((response) => send(res, response ?? new Response('Not found', { status: 404 }), req.method === 'HEAD'))
        .catch((cause: unknown) => {
          console.error('[scene-engine] request failed', cause)
          if (!res.headersSent) res.statusCode = 500
          res.end()
        })
    })
    yield* Effect.acquireRelease(
      Effect.callback<void, ListenFailed>((resume) => {
        server.once('error', (cause) => resume(Effect.fail(new ListenFailed({ message: cause.message }))))
        server.listen(options.port, options.host, () => resume(Effect.void))
      }),
      () => Effect.callback<void>((resume) => void server.close(() => resume(Effect.void))),
    )
    yield* Effect.log(`scene-engine on ${origin}, app from ${options.webDir}`)
  }),
)

Layer.launch(ServerLive).pipe(Effect.runFork)
