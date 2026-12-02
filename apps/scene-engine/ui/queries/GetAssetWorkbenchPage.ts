import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { AssetWorkbenchPageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { ProjectTag, AssetCreationsTag } from './tags'

/** The asset workbench's data: the project and its workbench items. */
export class GetAssetWorkbenchPage extends Query.Service<GetAssetWorkbenchPage>()('scene-engine/GetAssetWorkbenchPage', {
  args: { projectId: Schema.String },
  success: AssetWorkbenchPageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ProjectTag, AssetCreationsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId }) => api.get(AssetWorkbenchPageData, `/api/pages/projects/${encodeURIComponent(projectId)}/asset-workbench`)
    }),
  )
}
