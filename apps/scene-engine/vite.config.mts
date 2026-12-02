/**
 * The single-page app (ui/main.ts) and, in dev, the API on the same port:
 * the `api` plugin hands /api/* and the two old redirects to server/app.ts,
 * loaded through Vite so it sees the `@/` alias. `vite build` writes the app
 * to dist/, which server/main.ts serves with the API in production.
 */
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

const here = import.meta.dirname

const api = (): Plugin => ({
  name: 'scene-engine-api',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const pathname = (req.url ?? '/').split('?')[0]!
      if (!pathname.startsWith('/api/') && pathname !== '/upload' && pathname !== '/asset-library') return next()
      void (async () => {
        const { handle } = (await server.ssrLoadModule('/server/app.ts')) as typeof import('./server/app.ts')
        const chunks: Array<Buffer> = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const method = req.method ?? 'GET'
        const headers = new Headers()
        for (const [name, value] of Object.entries(req.headers)) {
          if (Array.isArray(value)) for (const item of value) headers.append(name, item)
          else if (value !== undefined) headers.set(name, value)
        }
        const body = method === 'GET' || method === 'HEAD' ? undefined : new Uint8Array(Buffer.concat(chunks))
        const request = new Request(new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`), {
          method,
          headers,
          ...(body === undefined ? {} : { body }),
        })
        const response = await handle(request)
        if (response === undefined) return next()
        res.statusCode = response.status
        response.headers.forEach((value, name) => res.setHeader(name, value))
        res.end(Buffer.from(await response.arrayBuffer()))
      })().catch(next)
    })
  },
})

export default defineConfig({
  root: here,
  // EFFECT_UI_DEVTOOLS_SERVER reaches the dev build as import.meta.env (see ui/main.ts).
  envPrefix: ['VITE_', 'EFFECT_UI_'],
  plugins: [tailwindcss(), api()],
  resolve: {
    alias: [{ find: /^@\//, replacement: `${resolve(here, 'app/_engine')}/` }],
  },
  build: {
    outDir: resolve(here, 'dist'),
    emptyOutDir: true,
    // public/assets holds project payloads, so the app's own files go under _app/.
    assetsDir: '_app',
  },
  server: {
    host: process.env.HOSTNAME ?? '127.0.0.1',
    port: Number(process.env.PORT ?? 3000),
    strictPort: true,
  },
})
