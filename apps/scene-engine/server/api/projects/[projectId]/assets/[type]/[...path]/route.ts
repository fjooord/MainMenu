import { Effect } from 'effect'
import { isAssetType } from '@/lib/asset-types'
import { projectFileResponse } from '@/lib/project-file-serving'
import { notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'

/**
 * One file of a project's assets, at its logical path: /assets/<type>/<path>
 * maps to <project>/Assets/Media/<type>/<path>, as the registries name it. The
 * scene renderer loads every image, glyph, video, audio and font asset here.
 * An unknown type, a missing file and a path that leaves the folder are 404.
 */
export function GET(_req: Request, { params }: { params: Promise<{ projectId: string; type: string; path: string[] }> }) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId, type, path } = yield* routeParams(params)
      if (!isAssetType(type)) return yield* notFound('Not found')
      return yield* projectFileResponse(projectId, 'assets', [type, ...path])
    }),
  )
}
