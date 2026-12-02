import { Effect } from 'effect'
import { discoverProjectFontAssetsEffect } from '@/lib/font-discovery'
import { runRoute } from '@/server/runtime'

export function GET(req: Request) {
  return runRoute(
    Effect.gen(function* () {
      const projectId = new URL(req.url).searchParams.get('project')
      return Response.json(yield* discoverProjectFontAssetsEffect(projectId, { urlMode: 'logical' }))
    }),
    { fallback: 'Font discovery failed' },
  )
}
