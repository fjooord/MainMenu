import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { isAssetType } from '@/lib/asset-types'
import { listAssetLibraryEffect } from '@/lib/asset-library'
import { defaultProjectId } from '@/lib/scenes'
import { badRequest } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export function GET(req: Request) {
  return runRoute(
    Effect.gen(function* () {
      const url = new URL(req.url)
      const typeParam = url.searchParams.get('type')
      const projectId = url.searchParams.get('project') ?? defaultProjectId()
      const includeUsage = url.searchParams.get('usage') !== '0'
      if (!projectId) return yield* badRequest('Missing projectId')
      if (typeParam && !isAssetType(typeParam)) return yield* badRequest('Invalid asset type')
      const type = typeParam && isAssetType(typeParam) ? typeParam : null
      const assets = yield* listAssetLibraryEffect({ type, projectId, includeUsage })
      return NextResponse.json({ assets })
    }),
  )
}
