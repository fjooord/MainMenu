import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { discoverProjectFontAssetsEffect } from '@/lib/font-discovery'
import { resolveProjectPaths } from '@/lib/project-paths'
import { fsTry, notFound, routeParams } from '@/server/errors'
import { runRoute } from '@/server/runtime'

export function GET(_req: Request, { params }: { params: Promise<{ projectId: string; registry: string }> }) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId, registry } = yield* routeParams(params)
      const paths = resolveProjectPaths(projectId)
      if (!paths) return yield* notFound('Project not found')

      if (registry === 'fonts') {
        return NextResponse.json(yield* discoverProjectFontAssetsEffect(projectId, { urlMode: 'logical' }))
      }

      const file =
        registry === 'assets' ? paths.assetRegistryFile : registry === 'modules' ? paths.moduleRegistryFile : null
      if (!file) return yield* notFound('Unknown registry')
      if (!existsSync(file)) return NextResponse.json({})

      // The registry is sent as it is on disk; the editor decodes it.
      const text = yield* fsTry('read', file, () => readFile(file, 'utf-8'))
      return new NextResponse(text, {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        },
      })
    }),
  )
}
