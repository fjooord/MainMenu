import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ProjectManifest } from '@/types/scene'
import { ApiError, projectApi, SceneApi } from '../shared/api'
import { ProjectTag } from './tags'

/** One project's manifest (project.json). */
export class GetProject extends Query.Service<GetProject>()('scene-engine/GetProject', {
  args: { projectId: Schema.String },
  success: ProjectManifest,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ProjectTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId }) => api.get(ProjectManifest, projectApi(projectId))
    }),
  )
}
