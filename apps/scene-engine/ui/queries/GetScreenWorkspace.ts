import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ScreenWorkspacePageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { ExtractionTag } from './tags'

/** One screen's decomposition tree: the extraction project, the screen, its nodes and its splits. */
export class GetScreenWorkspace extends Query.Service<GetScreenWorkspace>()('scene-engine/GetScreenWorkspace', {
  args: { projectId: Schema.String, screenId: Schema.String },
  success: ScreenWorkspacePageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId, screenId }) => api.get(ScreenWorkspacePageData, `/api/pages/projects/${encodeURIComponent(projectId)}/screen-breakdown/screens/${encodeURIComponent(screenId)}`)
    }),
  )
}
