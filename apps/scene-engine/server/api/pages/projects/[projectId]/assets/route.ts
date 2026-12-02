import { Effect } from 'effect'
import { listAssetLibraryEffect } from '@/lib/asset-library'
import { isAssetType } from '@/lib/asset-types'
import { loadProject } from '@/lib/scenes'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { ProjectAssetsPageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string }> }

/** The project assets page's data: the assets of `?type=`, or of every type when it is missing or unknown. */
export function GET(req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const project = loadProject(projectId)
      if (!project) return yield* notFound('Project not found')
      const typeParam = new URL(req.url).searchParams.get('type')
      const type = typeParam && isAssetType(typeParam) ? typeParam : null
      const assets = yield* listAssetLibraryEffect({ type, projectId, includeUsage: true })
      const data: ProjectAssetsPageData = { project, assets }
      return Response.json(data)
    }),
  )
}
