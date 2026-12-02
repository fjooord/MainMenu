import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { discoverProjectFontAssetsEffect } from '@/lib/font-discovery'
import { runRoute } from '@/server/runtime'

export function GET(req: Request) {
  return runRoute(
    Effect.gen(function* () {
      const projectId = new URL(req.url).searchParams.get('project')
      return NextResponse.json(yield* discoverProjectFontAssetsEffect(projectId, { urlMode: 'logical' }))
    }),
    { fallback: 'Font discovery failed' },
  )
}
