import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ApiError, SceneApi } from '../../shared/api'
import { ScenesTag } from '../../queries/tags'
import { SceneDoc } from '../domain/scene-ops'

/** One scene file, for the scene preview. */
export class GetScene extends Query.Service<GetScene>()('scene-engine/editor/GetScene', {
  args: { sceneId: Schema.String, projectId: Schema.NullOr(Schema.String) },
  success: SceneDoc,
  error: ApiError,
  staleTime: '0 seconds',
  tags: [ScenesTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ sceneId, projectId }) => api.get(SceneDoc, `/api/scenes/${sceneId}${projectId ? `?project=${encodeURIComponent(projectId)}` : ''}`)
    }),
  )
}
