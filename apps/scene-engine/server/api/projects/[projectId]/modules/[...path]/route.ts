import { Effect } from 'effect'
import { projectFileResponse } from '@/lib/project-file-serving'
import { routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export function GET(
  _req: Request,
  { params }: { params: Promise<{ projectId: string; path: string[] }> },
) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId, path } = yield* routeParams(params)
      return yield* projectFileResponse(projectId, 'modules', path)
    }),
  )
}
