import { readdir } from 'fs/promises'
import { existsSync } from 'fs'
import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { isAssetType } from '@/lib/asset-types'
import { listAssetLibraryEffect } from '@/lib/asset-library'
import { defaultProjectId } from '@/lib/scenes'
import { resolveProjectPaths } from '@/lib/project-paths'
import { badRequest, fsTry, notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  return runRoute(
    Effect.gen(function* () {
      const { type } = yield* routeParams(params)
      if (!isAssetType(type)) return yield* badRequest('Invalid asset type')
      const projectId = new URL(req.url).searchParams.get('project') ?? defaultProjectId()
      const projectPaths = resolveProjectPaths(projectId)
      if (!projectPaths) return yield* notFound('Project not found')
      const assets = yield* listAssetLibraryEffect({ type, projectId, includeUsage: false })
      const dir = projectPaths.mediaDir(type)
      if (!existsSync(dir)) return NextResponse.json({ assets, files: [] })
      const entries = yield* fsTry('readdir', dir, () => readdir(dir, { withFileTypes: true }))
      const logicalBase = type === 'font' ? '/fonts' : `/assets/${type}`
      const files = entries
        .filter((e) => e.isFile() && !e.name.startsWith('.'))
        .map((e) => ({ name: e.name, file: `${logicalBase}/${e.name}` }))
      return NextResponse.json({ assets, files })
    }),
  )
}
