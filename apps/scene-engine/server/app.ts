/**
 * One request in, one Response out: the API routes, the two server
 * redirects the Next.js pages made, then the single-page app's files. Every
 * other path gets index.html, so each old page URL opens the app, and the
 * app's router picks the page. The dev server (vite.config.ts) and the
 * production server (server/main.ts) both call `handle`.
 */
import { existsSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { defaultProjectId } from '@/lib/scenes'
import { apiRoutes, type RouteHandler, type RouteParams } from './routes'

/** Matches a path against a route pattern and returns its params, or undefined. */
export const matchPattern = (pattern: string, pathname: string): RouteParams | undefined => {
  const want = pattern.split('/').filter(Boolean)
  const have = pathname.split('/').filter(Boolean)
  const params: Record<string, string | ReadonlyArray<string>> = {}
  for (let index = 0; index < want.length; index += 1) {
    const part = want[index]!
    if (part.startsWith('*')) {
      const rest = have.slice(index)
      if (rest.length === 0) return undefined
      params[part.slice(1)] = rest.map(decodeURIComponent)
      return params
    }
    const segment = have[index]
    if (segment === undefined) return undefined
    if (part.startsWith(':')) params[part.slice(1)] = decodeURIComponent(segment)
    else if (part !== segment) return undefined
  }
  return have.length === want.length ? params : undefined
}

/** No API route matches the URL. The header tells it apart from a route's own 404. */
const notFoundJson = () => Response.json({ error: 'Not found' }, { status: 404, headers: { 'x-scene-engine-route': 'none' } })

const handleApi = (req: Request, pathname: string): Promise<Response> | Response => {
  for (const route of apiRoutes) {
    const params = matchPattern(route.pattern, pathname)
    if (params === undefined) continue
    const handler = route.handlers[req.method as keyof typeof route.handlers] as RouteHandler | undefined
    if (handler === undefined) return new Response(null, { status: 405 })
    return handler(req, { params: Promise.resolve(params) as Promise<never> })
  }
  return notFoundJson()
}

/** The old server redirects: /upload and /asset-library open the default project's page. */
const redirectTarget = (url: URL): string | undefined => {
  if (url.pathname !== '/upload' && url.pathname !== '/asset-library') return undefined
  const projectId = url.searchParams.get('project')?.trim() || defaultProjectId()
  if (!projectId) return undefined
  const base = `/projects/${encodeURIComponent(projectId)}`
  if (url.pathname === '/upload') return `${base}/assets/upload`
  const type = url.searchParams.get('type')
  return `${base}/assets${type ? `?${new URLSearchParams({ type }).toString()}` : ''}`
}

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
}

/** The folder of the built app: vite build's outDir, `_app/` holds its hashed files. */
const APP_ASSETS = '/_app/'

const staticFile = async (webDir: string, pathname: string): Promise<Response | undefined> => {
  const file = path.resolve(webDir, `.${decodeURIComponent(pathname)}`)
  if (!file.startsWith(path.resolve(webDir) + path.sep)) return undefined
  if (!existsSync(file) || !statSync(file).isFile()) return undefined
  const headers: Record<string, string> = {
    'content-type': CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
  }
  if (pathname.startsWith(APP_ASSETS)) headers['cache-control'] = 'public, max-age=31536000, immutable'
  return new Response(new Uint8Array(await readFile(file)), { headers })
}

/**
 * Each page URL of the old Next.js app, and how its page found its record.
 * `check` names the page-data route that runs the same lookup the old server
 * page ran before notFound(); a 404 from it makes the page's status 404.
 * Pages with no `check` (the editor and the scene preview were client pages)
 * always answered 200.
 */
const PAGES: ReadonlyArray<{ readonly pattern: string; readonly check?: (params: RouteParams) => string }> = [
  { pattern: '/' },
  { pattern: '/editor' },
  { pattern: '/scenes/:id' },
  ...[
    '/projects/:projectId',
    '/projects/:projectId/assets',
    '/projects/:projectId/asset-workbench',
    '/projects/:projectId/asset-workbench/assets/:assetId',
    '/projects/:projectId/component-workbench',
    '/projects/:projectId/screen-breakdown',
    '/projects/:projectId/screen-breakdown/screens/:screenId',
  ].map((pattern) => ({ pattern, check: (params: RouteParams) => `/api/pages${fill(pattern, params)}` })),
  // The settings and upload pages looked up the project only.
  ...['/projects/:projectId/settings', '/projects/:projectId/assets/upload'].map((pattern) => ({
    pattern,
    check: (params: RouteParams) => `/api/pages${fill('/projects/:projectId', params)}`,
  })),
]

const fill = (pattern: string, params: RouteParams) =>
  pattern.replace(/:(\w+)/g, (_, name: string) => encodeURIComponent(String(params[name])))

/**
 * The status the old app sent for a page URL: 404 for an unknown URL, for
 * /upload and /asset-library with no project to open, and for a page whose
 * project, asset or screen is missing; else 200. The app shows its 404 view
 * for each of these by itself.
 */
const pageStatus = async (req: Request, url: URL): Promise<number> => {
  for (const page of PAGES) {
    const params = matchPattern(page.pattern, url.pathname)
    if (params === undefined) continue
    if (page.check === undefined) return 200
    const answer = await handleApi(new Request(new URL(page.check(params), url.origin), { headers: req.headers }), page.check(params))
    return answer.status === 404 ? 404 : 200
  }
  return 404
}

export interface HandleOptions {
  /** The built app folder. Unset in dev, where Vite serves the app. */
  readonly webDir?: string | undefined
}

/**
 * The API and the redirects answer here. In production the app's files and
 * index.html do too. In dev, undefined hands the request back to Vite.
 */
export const handle = async (req: Request, options: HandleOptions = {}): Promise<Response | undefined> => {
  const url = new URL(req.url)
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    const answer = await handleApi(req, url.pathname)
    // Next.js answered an unknown /api URL with its HTML 404 page, as any unknown URL; the app's page is the same here.
    if (answer.status !== 404 || answer.headers.get('x-scene-engine-route') !== 'none' || options.webDir === undefined) return answer
    return new Response(new Uint8Array(await readFile(path.join(options.webDir, 'index.html'))), {
      status: 404,
      headers: { 'content-type': CONTENT_TYPES['.html']!, 'cache-control': 'no-cache' },
    })
  }
  // Next.js sent a path with a trailing slash to the same path without it (308).
  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    return new Response(null, { status: 308, headers: { location: `${url.pathname.replace(/\/+$/, '') || '/'}${url.search}` } })
  }
  const target = redirectTarget(url)
  if (target !== undefined) return new Response(null, { status: 307, headers: { location: target } })
  if (options.webDir === undefined) return undefined
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 })
  const file = url.pathname === '/' ? undefined : await staticFile(options.webDir, url.pathname)
  if (file !== undefined) return file
  if (url.pathname.startsWith(APP_ASSETS)) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(await readFile(path.join(options.webDir, 'index.html'))), {
    status: await pageStatus(req, url),
    headers: { 'content-type': CONTENT_TYPES['.html']!, 'cache-control': 'no-cache' },
  })
}
