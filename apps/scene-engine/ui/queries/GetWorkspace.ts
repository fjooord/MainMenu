import { Query } from '@effect/ui'
import { Effect } from 'effect'
import { WorkspaceOverview } from '@/types/wire'
import { ApiError, SceneApi } from '../shared/api'
import { WorkspaceTag } from './tags'

/** The dashboard's projects and the catalog's diagnostics. */
export class GetWorkspace extends Query.Service<GetWorkspace>()('scene-engine/GetWorkspace', {
  args: {},
  success: WorkspaceOverview,
  error: ApiError,
  // The old pages read on every visit (no-store), so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [WorkspaceTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return () => api.get(WorkspaceOverview, '/api/workspace')
    }),
  )
}

