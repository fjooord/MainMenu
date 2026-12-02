import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { ComponentWorkbenchPageData } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { ProjectTag } from './tags'

/** The component workbench's data: the project and its component modules. */
export class GetComponentWorkbenchPage extends Query.Service<GetComponentWorkbenchPage>()('scene-engine/GetComponentWorkbenchPage', {
  args: { projectId: Schema.String },
  success: ComponentWorkbenchPageData,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [ProjectTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ projectId }) => api.get(ComponentWorkbenchPageData, `/api/pages/projects/${encodeURIComponent(projectId)}/component-workbench`)
    }),
  )
}
