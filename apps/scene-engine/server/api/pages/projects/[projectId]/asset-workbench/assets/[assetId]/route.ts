import { Effect } from 'effect'
import { readAssetCreation } from '@/features/asset-creation/store'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'
import type { AssetWorkbenchItemPageData } from '@/types/wire'

type Context = { params: Promise<{ projectId: string; assetId: string }> }

/** One asset workbench item's page data: its record. */
export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId, assetId } = yield* routeParams(params)
      const record = yield* readAssetCreation(projectId, assetId)
      if (!record) return yield* notFound('Asset not found')
      const data: AssetWorkbenchItemPageData = record
      return Response.json(data)
    }),
  )
}
