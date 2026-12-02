import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ScreenBreakdownPageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { ProjectTag, ExtractionTag } from './tags'

/** The screen breakdown's data: the project and its reference screens. */
export class GetScreenBreakdownPage extends Query.Service<GetScreenBreakdownPage>()('scene-engine/GetScreenBreakdownPage', {
  args: { projectId: Schema.String },
  success: ScreenBreakdownPageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ProjectTag, ExtractionTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId }) => api.get(ScreenBreakdownPageData, `/api/pages/projects/${encodeURIComponent(projectId)}/screen-breakdown`)
    }),
  )
}
