import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { AssetWorkbenchItemPageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { AssetCreationsTag } from './tags'

/** One asset workbench item's record. */
export class GetAssetWorkbenchItemPage extends Query.Service<GetAssetWorkbenchItemPage>()('scene-engine/GetAssetWorkbenchItemPage', {
  args: { projectId: Schema.String, assetId: Schema.String },
  success: AssetWorkbenchItemPageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [AssetCreationsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, assetId }) => api.get(AssetWorkbenchItemPageData, `/api/pages/projects/${encodeURIComponent(projectId)}/asset-workbench/assets/${encodeURIComponent(assetId)}`)
    }),
  )
}
