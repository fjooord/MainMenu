import { Effect } from 'effect'
import { discoverScenes, loadProject } from '@/lib/scenes'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { ProjectPageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string }> }

/** The project page's data: the project and its scenes. */
export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const project = loadProject(projectId)
      if (!project) return yield* notFound('Project not found')
      const data: ProjectPageData = { project, scenes: discoverScenes(projectId) }
      return Response.json(data)
    }),
  )
}
