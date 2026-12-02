import { Effect } from 'effect'
import { readProject as readExtractionProject } from '@/features/asset-extraction/store'
import { loadProject } from '@/lib/scenes'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { ScreenBreakdownPageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string }> }

/** The screen breakdown's data: the project and its reference screens, none before the first is added. */
export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const project = loadProject(projectId)
      if (!project) return yield* notFound('Project not found')
      const breakdown = yield* readExtractionProject(projectId)
      const data: ScreenBreakdownPageData = { project, screens: breakdown?.screens ?? [] }
      return Response.json(data)
    }),
  )
}
