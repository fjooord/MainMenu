import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { Effect } from 'effect'
import { resolveProjectPaths } from '@/lib/project-paths'
import { loadProject } from '@/lib/scenes'
import { fsSync, notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { ModuleEntry } from '@/types/scene'
import type { ComponentModuleSummary, ComponentWorkbenchPageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string }> }

const labelFromId = (id: string) =>
  id
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())

const moduleDir = (entry: ModuleEntry) => (entry.path ? path.posix.dirname(entry.path) : '')

/** The project's component modules from its module registry, by label then id. */
const listComponentModules = (projectId: string) =>
  Effect.gen(function* () {
    const paths = resolveProjectPaths(projectId)
    if (!paths || !existsSync(paths.moduleRegistryFile)) return []
    const file = paths.moduleRegistryFile
    const text = yield* fsSync('read', file, () => readFileSync(file, 'utf-8'))
    const registry = yield* fsSync('parse', file, () => JSON.parse(text) as Record<string, ModuleEntry>)
    return Object.entries(registry)
      .filter(([, entry]) => entry.type === 'component')
      .map(([id, entry]): ComponentModuleSummary => ({ id, label: labelFromId(id), dir: moduleDir(entry) }))
      .sort((a, b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
  })

/** The component workbench's data: the project and its component modules. */
export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const project = loadProject(projectId)
      if (!project) return yield* notFound('Project not found')
      const data: ComponentWorkbenchPageData = { project, components: yield* listComponentModules(projectId) }
      return Response.json(data)
    }),
  )
}
