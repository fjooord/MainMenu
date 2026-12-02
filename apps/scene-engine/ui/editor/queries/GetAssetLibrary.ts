import { Query } from '@effect/ui'
import { Effect, Schema } from 'effect'
import { AssetLibraryRecord, AssetType } from '@/types/scene'
import { ApiError, SceneApi } from '../../shared/api'
import { AssetsTag } from '../../queries/tags'

const AssetLibrary = Schema.Struct({ assets: Schema.optional(Schema.Array(AssetLibraryRecord)) })

/** The project's assets of one type, for the inspector's asset swap select. */
export class GetAssetLibrary extends Query.Service<GetAssetLibrary>()('scene-engine/editor/GetAssetLibrary', {
  args: { type: AssetType, projectId: Schema.NullOr(Schema.String) },
  success: Schema.Array(AssetLibraryRecord),
  error: ApiError,
  // The old editor read on every mount, so a cached result is stale at once.
  staleTime: '0 seconds',
  tags: [AssetsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* SceneApi
      return ({ type, projectId }) => {
        const params = new URLSearchParams({ type, usage: '0' })
        if (projectId) params.set('project', projectId)
        return api.get(AssetLibrary, `/api/asset-library?${params.toString()}`).pipe(
          Effect.map(({ assets }) => assets ?? []),
          Effect.mapError((error) => new ApiError({ status: error.status, message: `Asset library failed: ${error.status}` })),
        )
      }
    }),
  )
}
