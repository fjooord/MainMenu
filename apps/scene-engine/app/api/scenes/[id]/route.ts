import { writeFile, mkdir, readFile } from 'fs/promises'
import { existsSync } from 'fs'
import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { isSceneId, resolveProjectPaths } from '@/lib/project-paths'
import { badRequest, fsTry, notFound, routeParams } from '@/server/errors'
import { readJsonObject } from '@/server/json'
import { runRoute } from '@/server/runtime'

type Context = { params: Promise<{ id: string }> }

export function GET(req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { id } = yield* routeParams(params)
      if (!isSceneId(id)) return yield* badRequest('Invalid scene id')
      const paths = resolveProjectPaths(new URL(req.url).searchParams.get('project'))
      if (!paths) return yield* notFound('Project not found')
      const file = paths.sceneFile(id)
      if (!existsSync(file)) return yield* notFound('Not found')
      const text = yield* fsTry('read', file, () => readFile(file, 'utf-8'))
      return new NextResponse(text, { headers: { 'Content-Type': 'application/json' } })
    }),
  )
}

export function PUT(req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { id } = yield* routeParams(params)
      if (!isSceneId(id)) return yield* badRequest('Invalid scene id')
      // The editor owns the scene's shape; the route stores any JSON object it sends.
      const body = yield* readJsonObject(req)
      const paths = resolveProjectPaths(new URL(req.url).searchParams.get('project'))
      if (!paths) return yield* notFound('Project not found')
      const dir = paths.sceneDir(id)
      if (!existsSync(dir)) yield* fsTry('mkdir', dir, () => mkdir(dir, { recursive: true }))
      const file = paths.sceneFile(id)
      yield* fsTry('write', file, () => writeFile(file, JSON.stringify(body, null, 2) + '\n', 'utf-8'))
      return new NextResponse(null, { status: 204 })
    }),
  )
}
