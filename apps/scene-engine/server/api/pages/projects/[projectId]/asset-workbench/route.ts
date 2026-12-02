import { Effect } from 'effect'
import { readAssetCreations } from '@/features/asset-creation/store'
import { loadProject } from '@/lib/scenes'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { AssetWorkbenchPageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string }> }

/** The asset workbench's data: the project and its workbench items, newest first. */
export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const project = loadProject(projectId)
      if (!project) return yield* notFound('Project not found')
      const data: AssetWorkbenchPageData = { project, assets: yield* readAssetCreations(projectId) }
      return Response.json(data)
    }),
  )
}
