/**
 * The editor's calls to the server and to the renderer's registry: load a
 * scene with its project and registry, load a component's property schema,
 * save the scene, export and deploy the project.
 */
import { Context, Effect, Layer, Schema } from 'effect'
import type { PostProcessingSettings, ProjectManifest, Registry, SceneJson } from '@/types/scene'
import { ProjectManifest as ProjectManifestSchema } from '@/types/scene'
import type { PropertySchema } from '@/types/property-schema'
import { ApiError, projectApi, SceneApi } from '../../shared/api'
import { SceneDoc } from '../domain/scene-ops'

const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

const projectQuery = (projectId: string | null) => (projectId ? `?project=${encodeURIComponent(projectId)}` : '')

/** What the editor loads before it shows a scene. */
export interface LoadedScene {
  readonly scene: SceneJson
  readonly project: ProjectManifest | null
  readonly registry: Registry | null
}

const isPropertySchema = (value: unknown): value is PropertySchema =>
  typeof value === 'object' && value !== null && 'sections' in value && Array.isArray(value.sections)

/** A fetch whose answer has no body we read, such as a 204. Fails with the API's error text. */
const sendNoContent = (path: string, init: RequestInit) =>
  Effect.gen(function* () {
    const res = yield* Effect.tryPromise({
      try: (signal) => fetch(path, { ...init, signal }),
      catch: (cause) => new ApiError({ status: 0, message: messageOf(cause) }),
    })
    return res
  })

const schemaCache = new Map<string, PropertySchema | null>()

export class EditorApi extends Context.Service<
  EditorApi,
  {
    readonly loadScene: (projectId: string | null, sceneId: string) => Effect.Effect<LoadedScene, ApiError>
    /** The `properties` export of a component module, or null. Never fails. */
    readonly loadComponentSchema: (modulePath: string) => Effect.Effect<PropertySchema | null>
    readonly saveScene: (projectId: string | null, sceneId: string, scene: SceneJson) => Effect.Effect<void, ApiError>
    /** Builds the project's zip and hands it to the browser as a download. */
    readonly exportProject: (projectId: string | null) => Effect.Effect<void, ApiError>
    /** Asks the user, then commits and pushes the saved project. False when the user said no. */
    readonly deployProject: (projectId: string | null) => Effect.Effect<boolean, ApiError>
    /** Writes the project's post-processing settings. */
    readonly savePostProcessing: (projectId: string, settings: PostProcessingSettings) => Effect.Effect<void, ApiError>
  }
>()('scene-engine/EditorApi') {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* () {
      const api = yield* SceneApi
      return {
        loadScene: (projectId, sceneId) =>
          Effect.gen(function* () {
            if (projectId) window.MELEE_PROJECT_ID = projectId
            const registry = Effect.tryPromise({
              try: () => import('@/renderer/asset-registry').then(async ({ loadRegistry, getRegistry }) => {
                await loadRegistry({ projectId })
                return getRegistry()
              }),
              catch: (cause) => new ApiError({ status: 0, message: messageOf(cause) }),
            })
            const project = projectId
              ? api.get(ProjectManifestSchema, projectApi(projectId)).pipe(Effect.orElseSucceed(() => null))
              : Effect.succeed(null)
            const scene = api.get(SceneDoc, `/api/scenes/${sceneId}${projectQuery(projectId)}`).pipe(
              Effect.mapError((error) => new ApiError({ status: error.status, message: `Failed to load scene '${sceneId}': ${error.status}` })),
            )
            const [loadedRegistry, loadedScene, loadedProject] = yield* Effect.all([registry, scene, project], { concurrency: 'unbounded' })
            return { scene: loadedScene, project: loadedProject, registry: loadedRegistry }
          }),
        loadComponentSchema: (modulePath) =>
          Effect.gen(function* () {
            const cached = schemaCache.get(modulePath)
            if (cached !== undefined) return cached
            const failed = (cause: unknown) => new ApiError({ status: 0, message: messageOf(cause) })
            const schema = yield* Effect.gen(function* () {
              const { resolveRuntimeUrl } = yield* Effect.tryPromise({ try: () => import('@/renderer/runtime-url'), catch: failed })
              const res = yield* Effect.tryPromise({ try: () => fetch(resolveRuntimeUrl(modulePath)), catch: failed })
              if (!res.ok) return yield* new ApiError({ status: res.status, message: `Failed to fetch ${modulePath}: ${res.status}` })
              const text = yield* Effect.tryPromise({ try: () => res.text(), catch: failed })
              const url = URL.createObjectURL(new Blob([text], { type: 'application/javascript' }))
              const mod: { readonly properties?: unknown } = yield* Effect.tryPromise({ try: () => import(/* @vite-ignore */ url), catch: failed })
              return isPropertySchema(mod.properties) ? mod.properties : null
            }).pipe(
              Effect.tapError((cause) => Effect.sync(() => console.warn('[component-schema-loader] failed to load', modulePath, cause))),
              Effect.orElseSucceed(() => undefined),
            )
            if (schema === undefined) return null
            schemaCache.set(modulePath, schema)
            return schema
          }),
        saveScene: (projectId, sceneId, scene) =>
          sendNoContent(`/api/scenes/${sceneId}${projectQuery(projectId)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(scene),
          }).pipe(
            Effect.flatMap((res) => (res.ok ? Effect.void : Effect.fail(new ApiError({ status: res.status, message: `Save failed: ${res.status}` })))),
          ),
        exportProject: (projectId) =>
          Effect.gen(function* () {
            if (!projectId) return yield* new ApiError({ status: 0, message: 'No active project to export.' })
            const res = yield* sendNoContent(`/api/export?project=${encodeURIComponent(projectId)}`, { method: 'POST' })
            if (!res.ok) {
              const text = yield* Effect.tryPromise({ try: () => res.text(), catch: (cause) => new ApiError({ status: res.status, message: messageOf(cause) }) })
              return yield* new ApiError({ status: res.status, message: `Export failed: ${res.status} ${text}` })
            }
            const blob = yield* Effect.tryPromise({ try: () => res.blob(), catch: (cause) => new ApiError({ status: res.status, message: messageOf(cause) }) })
            const match = res.headers.get('Content-Disposition')?.match(/filename="?([^"]+)"?/i)
            const filename = match?.[1] ?? `${projectId}.zip`
            yield* Effect.sync(() => {
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = filename
              document.body.appendChild(a)
              a.click()
              a.remove()
              URL.revokeObjectURL(url)
            })
          }),
        deployProject: (projectId) =>
          Effect.gen(function* () {
            if (!projectId) return yield* new ApiError({ status: 0, message: 'No active project to deploy.' })
            if (!window.confirm('Commit and push the saved project workspace for deployment?')) return false
            const res = yield* sendNoContent(projectApi(projectId, '/deploy'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({}),
            })
            if (res.ok) return true
            const body = yield* Effect.tryPromise(() => res.json()).pipe(Effect.orElseSucceed(() => ({})))
            const error = typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : null
            return yield* new ApiError({ status: res.status, message: error ?? `Deploy failed: ${res.status}` })
          }),
        savePostProcessing: (projectId, settings) =>
          sendNoContent(`/api/projects/${projectId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ postProcessing: settings }),
          }).pipe(
            Effect.flatMap((res) =>
              res.ok ? Effect.void : Effect.fail(new ApiError({ status: res.status, message: `Project update failed with status ${res.status}` })),
            ),
          ),
      }
    }),
  ).pipe(Layer.provide(SceneApi.layer))
}

declare global {
  interface Window {
    MELEE_PROJECT_ID?: string
  }
}
