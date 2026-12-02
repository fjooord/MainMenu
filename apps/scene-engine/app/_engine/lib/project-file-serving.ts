import { existsSync } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { resolveProjectPaths, safeResolveChild, type ProjectPaths } from '@/lib/project-paths'
import { Effect, Schema } from "effect"
import { fsTry, notFound } from '@/server/errors'

const ProjectFileKind = Schema.Literals(["assets", "modules", "fonts"])
type ProjectFileKind = typeof ProjectFileKind.Type

function contentType(absPath: string) {
  switch (path.extname(absPath).toLowerCase()) {
    case '.css':
      return 'text/css; charset=utf-8'
    case '.js':
    case '.mjs':
      return 'application/javascript; charset=utf-8'
    case '.json':
      return 'application/json; charset=utf-8'
    case '.svg':
      return 'image/svg+xml'
    case '.png':
      return 'image/png'
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.webp':
      return 'image/webp'
    case '.gif':
      return 'image/gif'
    case '.ico':
      return 'image/x-icon'
    case '.mp4':
      return 'video/mp4'
    case '.webm':
      return 'video/webm'
    case '.mp3':
      return 'audio/mpeg'
    case '.wav':
      return 'audio/wav'
    case '.otf':
      return 'font/otf'
    case '.ttf':
      return 'font/ttf'
    case '.woff':
      return 'font/woff'
    case '.woff2':
      return 'font/woff2'
    default:
      return 'application/octet-stream'
  }
}

function isTextFile(absPath: string) {
  return ['.css', '.html', '.js', '.json', '.mjs', '.svg', '.txt'].includes(path.extname(absPath).toLowerCase())
}

export function rewriteProjectLogicalReferences(text: string, projectId: string) {
  const projectPrefix = `/api/projects/${encodeURIComponent(projectId)}`
  return text.replace(/(["'(`])\/(assets|modules|fonts)\//g, `$1${projectPrefix}/$2/`)
}

function rootForKind(paths: ProjectPaths, kind: ProjectFileKind) {
  if (kind === 'assets') return paths.mediaRoot
  if (kind === 'modules') return paths.modulesRoot
  return paths.fontsRoot
}

/** Serves one file of a project's assets, modules or fonts. Fails with a 404 RouteFailure. */
export const projectFileResponse = Effect.fn('projectFileResponse')(function* (
  projectId: string,
  kind: ProjectFileKind,
  childPath: string[],
) {
  const paths = resolveProjectPaths(projectId)
  if (!paths) return yield* notFound('Project not found')

  const root = rootForKind(paths, kind)
  const absPath = safeResolveChild(root, childPath)
  if (!absPath || !existsSync(absPath)) return yield* notFound('Not found')
  // safeResolveChild checks the path's text; a symlink inside the folder can still point out of it.
  // Both real paths are compared before any read, and a file outside the folder is a 404.
  const [realRoot, realFile] = yield* fsTry('realpath', absPath, () => Promise.all([realpath(root), realpath(absPath)]))
  const inside = path.relative(realRoot, realFile)
  if (inside === '' || inside.startsWith('..') || path.isAbsolute(inside)) return yield* notFound('Not found')

  const info = yield* fsTry('stat', absPath, () => stat(absPath))
  if (!info.isFile()) return yield* notFound('Not found')

  const headers = {
    'Content-Type': contentType(absPath),
    'Cache-Control': 'no-store',
  }

  if (isTextFile(absPath)) {
    const text = yield* fsTry('read', absPath, () => readFile(absPath, 'utf-8'))
    return new Response(rewriteProjectLogicalReferences(text, projectId), { headers })
  }

  const bytes = yield* fsTry('read', absPath, () => readFile(absPath))
  return new Response(new Uint8Array(bytes), { headers })
})
