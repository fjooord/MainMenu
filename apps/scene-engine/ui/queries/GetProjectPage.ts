import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ProjectPageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { ProjectTag, ScenesTag } from './tags'

/** The project page's data: the project and its scenes. */
export class GetProjectPage extends Query.Service<GetProjectPage>()('scene-engine/GetProjectPage', {
  args: { projectId: Schema.String },
  success: ProjectPageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ProjectTag, ScenesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId }) => api.get(ProjectPageData, `/api/pages/projects/${encodeURIComponent(projectId)}`)
    }),
  )
}
