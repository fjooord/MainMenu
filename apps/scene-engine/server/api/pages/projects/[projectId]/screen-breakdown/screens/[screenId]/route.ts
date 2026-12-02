import { Effect } from 'effect'
import { readWorkspace } from '@/features/asset-extraction/store'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { ScreenWorkspacePageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string; screenId: string }> }

/** One screen's workspace: the extraction project, the screen, its nodes and its splits. */
export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId, screenId } = yield* routeParams(params)
      const workspace = yield* readWorkspace(projectId, screenId)
      if (!workspace) return yield* notFound('Screen not found')
      const data: ScreenWorkspacePageData = workspace
      return Response.json(data)
    }),
  )
}
