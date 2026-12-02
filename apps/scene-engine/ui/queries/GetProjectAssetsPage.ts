import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ProjectAssetsPageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { ProjectTag, AssetsTag } from './tags'

/** The project assets page's data: the assets of one type (null: every type), with their usage. */
export class GetProjectAssetsPage extends Query.Service<GetProjectAssetsPage>()('scene-engine/GetProjectAssetsPage', {
  args: { projectId: Schema.String, type: Schema.NullOr(Schema.String) },
  success: ProjectAssetsPageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ProjectTag, AssetsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, type }) => api.get(ProjectAssetsPageData, `/api/pages/projects/${encodeURIComponent(projectId)}/assets${type === null ? '' : `?${new URLSearchParams({ type }).toString()}`}`)
    }),
  )
}
