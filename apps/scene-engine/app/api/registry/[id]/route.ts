import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { readAssetRegistryEffect, writeAssetRegistryEffect } from '@/lib/asset-library'
import { defaultProjectId } from '@/lib/scenes'
import { badRequest, notFound, routeParams } from '@/server/errors'
import { readJsonObject } from '@/server/json'
import { runRoute } from '@/server/runtime'

export function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return runRoute(
    Effect.gen(function* () {
      const { id } = yield* routeParams(params)
      const body = yield* readJsonObject(req)
      const url = new URL(req.url)
      const projectRaw = url.searchParams.get('project') ?? body.projectId
      const projectId = typeof projectRaw === 'string' && projectRaw.trim() ? projectRaw.trim() : defaultProjectId()
      if (!projectId) return yield* badRequest('Missing projectId')
      const file = body.file
      if (typeof file !== 'string' || file === '') {
        return yield* badRequest('Body must include a string `file` field')
      }

      const registry = yield* readAssetRegistryEffect(projectId)
      const entry = registry[id]
      if (!entry) return yield* notFound(`Unknown container id: ${id}`)

      const expectedPrefix = entry.type === 'font' ? '/fonts/' : `/assets/${entry.type}/`
      if (!file.startsWith(expectedPrefix)) return yield* badRequest(`File path must be under ${expectedPrefix}`)

      registry[id] = { ...entry, file }
      yield* writeAssetRegistryEffect(registry, projectId)
      return NextResponse.json({ id, type: entry.type, file })
    }),
    { fallback: 'Registry update failed' },
  )
}
