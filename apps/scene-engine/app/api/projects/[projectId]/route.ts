import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { Effect } from 'effect'
import { NextResponse } from 'next/server'
import { normalizePostProcessing } from '@/lib/post-processing'
import { PROJECT_ID_RE, resolveProjectPaths } from '@/lib/project-paths'
import { badRequest, fsTry, notFound, RouteFailure, routeParams } from '@/server/errors'
import { readJsonObject, readProjectManifest } from '@/server/json'
import { runRoute } from '@/server/runtime'
import type { ProjectManifest, ProjectWebSettings } from '@/types/scene'

type Context = { params: Promise<{ projectId: string }> }

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function cleanString(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

const cleanFavicon = (value: unknown) =>
  Effect.gen(function* () {
    const favicon = cleanString(value)
    if (!favicon) return ''
    if (!favicon.startsWith('/assets/')) {
      return yield* badRequest('Favicon must be a project asset path beginning with /assets/.')
    }
    if (favicon.includes('..') || favicon.includes('\\')) return yield* badRequest('Favicon path is invalid.')
    return favicon
  })

const nextWebSettings = (current: ProjectWebSettings | undefined, value: unknown) =>
  Effect.gen(function* () {
    if (!isRecord(value)) return current ?? {}
    const next: ProjectWebSettings = { ...(current ?? {}) }
    if ('title' in value) {
      const title = cleanString(value.title)
      if (title) next.title = title
      else delete next.title
    }
    if ('favicon' in value) {
      const favicon = yield* cleanFavicon(value.favicon)
      if (favicon) next.favicon = favicon
      else delete next.favicon
    }
    return next
  })

const projectManifestFile = (projectId: string) =>
  Effect.gen(function* () {
    if (!PROJECT_ID_RE.test(projectId)) return yield* badRequest('Invalid project id')
    const paths = resolveProjectPaths(projectId)
    if (!paths || !existsSync(paths.manifestFile)) return yield* notFound('Project not found')
    return paths.manifestFile
  })

const manifestUnreadable = new RouteFailure({ status: 500, error: 'Project manifest could not be read' })

export function GET(_req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const file = yield* projectManifestFile(projectId)
      const project = yield* readProjectManifest(file)
      if (!project) return yield* manifestUnreadable
      return NextResponse.json(project)
    }),
  )
}

export function PATCH(req: Request, { params }: Context) {
  return runRoute(
    Effect.gen(function* () {
      const { projectId } = yield* routeParams(params)
      const file = yield* projectManifestFile(projectId)
      const body = yield* readJsonObject(req)
      const project = yield* readProjectManifest(file)
      if (!project) return yield* manifestUnreadable

      const web = yield* nextWebSettings(project.web, body.web)
      const nextProject: ProjectManifest = { ...project, web }
      if (Object.keys(web).length === 0) delete nextProject.web
      if ('postProcessing' in body) {
        if (body.postProcessing === null) {
          delete nextProject.postProcessing
        } else if (isRecord(body.postProcessing)) {
          nextProject.postProcessing = normalizePostProcessing(body.postProcessing)
        }
      }

      yield* fsTry('write', file, () => writeFile(file, JSON.stringify(nextProject, null, 2) + '\n', 'utf-8'))
      return NextResponse.json(nextProject)
    }),
  )
}
