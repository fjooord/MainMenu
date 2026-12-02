import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { discoverScenes } from '@/lib/scenes'
import { PROJECT_ID_RE, resolveProjectPaths } from '@/lib/project-paths'
import { badRequest, fsTry, notFound, RouteFailure } from '@/server/errors'
import { readJsonObject, readProjectManifest } from '@/server/json'
import { runRoute } from '@/server/runtime'
import type { ProjectManifest, SceneJson, StageDef } from '@/types/scene'

export function GET(req: Request) {
  return runRoute(
    Effect.sync(() => NextResponse.json(discoverScenes(new URL(req.url).searchParams.get('project')))),
  )
}

function sceneIdFromName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeStage(stage: unknown): StageDef {
  if (isRecord(stage)) {
    const width = Number(stage.width)
    const height = Number(stage.height)
    if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
      return { width, height }
    }
  }
  return { width: 1440, height: 1080 }
}

function uniqueGeneratedId(baseId: string, isTaken: (id: string) => boolean) {
  if (!isTaken(baseId)) return baseId
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${baseId}-${index}`
    if (!isTaken(candidate)) return candidate
  }
  return null
}

export function POST(req: Request) {
  return runRoute(
    Effect.gen(function* () {
      const projectId = new URL(req.url).searchParams.get('project')
      const paths = resolveProjectPaths(projectId)
      if (!paths || !existsSync(paths.manifestFile)) return yield* notFound('Project not found')

      const body = yield* readJsonObject(req)
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (!name) return yield* badRequest('Scene name is required')

      const explicitId = typeof body.id === 'string' ? sceneIdFromName(body.id) : ''
      const generatedId = sceneIdFromName(name)
      const baseId = explicitId || generatedId
      if (!baseId || !PROJECT_ID_RE.test(baseId)) {
        return yield* badRequest('Scene id must contain letters or numbers')
      }

      const project = yield* readProjectManifest(paths.manifestFile)
      if (!project) {
        return yield* new RouteFailure({ status: 500, error: 'Project manifest could not be read' })
      }

      const sceneRefs = Array.isArray(project.scenes) ? project.scenes : []
      const existingIds = new Set(sceneRefs.map((scene) => scene.id))
      const requestedId = explicitId || null
      // Ids that fail PROJECT_ID_RE never reach sceneFile: baseId passed the check, and suffixes keep it valid.
      const isTaken = (sceneId: string) => existingIds.has(sceneId) || existsSync(paths.sceneFile(sceneId))
      const id = requestedId ? baseId : uniqueGeneratedId(baseId, isTaken)

      if (!id) return yield* new RouteFailure({ status: 409, error: 'Could not create a unique scene id' })
      if (isTaken(id)) return yield* new RouteFailure({ status: 409, error: `Scene '${id}' already exists` })

      const scene: SceneJson = {
        id,
        name,
        stage: normalizeStage(project.stage),
        objects: [],
      }
      const nextProject: ProjectManifest = {
        ...project,
        entry: project.entry || id,
        scenes: [...sceneRefs, { id, name }],
        stage: normalizeStage(project.stage),
      }

      const sceneDir = paths.sceneDir(id)
      const sceneFile = paths.sceneFile(id)
      yield* fsTry('mkdir', sceneDir, () => mkdir(sceneDir, { recursive: true }))
      yield* fsTry('write', sceneFile, () => writeFile(sceneFile, JSON.stringify(scene, null, 2) + '\n', 'utf-8'))
      yield* fsTry('write', paths.manifestFile, () =>
        writeFile(paths.manifestFile, JSON.stringify(nextProject, null, 2) + '\n', 'utf-8'),
      )
      return NextResponse.json({ id, name })
    }),
  )
}
