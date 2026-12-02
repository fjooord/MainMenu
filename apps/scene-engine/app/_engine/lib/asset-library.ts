import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { Data, Effect, Schema } from 'effect'
import { fsSync } from '@/server/errors'
import { runServerSync } from '@/server/runtime'
import { defaultProjectId, discoverProjects, loadProject } from '@/lib/scenes'
import { isSceneId, resolveProjectPaths, type ProjectPaths } from '@/lib/project-paths'
import {
  AssetContainer,
  type AssetLibraryRecord,
  type AssetType,
  type AssetUsageLocation,
  type SceneJson,
  type SceneObject,
} from '@/types/scene'

const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function selectedProjectId(projectId?: string | null) {
  return projectId ?? defaultProjectId()
}

/** The asset registry needs a project from the catalog, and none was found. */
export class ProjectRequired extends Data.TaggedError('ProjectRequired')<{ readonly message: string }> {}

/** assets.json is not valid JSON, or an entry does not match AssetContainer. */
export class AssetRegistryInvalid extends Data.TaggedError('AssetRegistryInvalid')<{
  readonly file: string
  readonly message: string
}> {}

const AssetRegistryJson = Schema.fromJsonString(Schema.Record(Schema.String, AssetContainer))

export const assetRegistryPathEffect = (projectId?: string | null) =>
  Effect.gen(function* () {
    const selected = selectedProjectId(projectId)
    const paths = resolveProjectPaths(selected)
    if (!selected || !paths) {
      return yield* new ProjectRequired({
        message: 'A catalog-backed project is required to resolve the asset registry.',
      })
    }
    return paths.assetRegistryFile
  })

export const readAssetRegistryEffect = Effect.fn('readAssetRegistry')(function* (projectId?: string | null) {
  const file = yield* assetRegistryPathEffect(projectId)
  if (!existsSync(file)) return {} as Record<string, AssetContainer>
  const text = yield* fsSync('read', file, () => readFileSync(file, 'utf-8'))
  yield* Schema.decodeUnknownEffect(AssetRegistryJson)(text).pipe(
    Effect.mapError((issue) => new AssetRegistryInvalid({ file, message: issue.message })),
  )
  // The decode checks every entry. Keep the parsed entries as they are, so a
  // write-back keeps keys that AssetContainer does not name.
  const entries: Record<string, AssetContainer> = JSON.parse(text)
  return entries
})

export const writeAssetRegistryEffect = Effect.fn('writeAssetRegistry')(function* (
  registry: Record<string, AssetContainer>,
  projectId?: string | null,
) {
  const file = yield* assetRegistryPathEffect(projectId)
  yield* fsSync('write', file, () => writeFileSync(file, JSON.stringify(registry, null, 2) + '\n', 'utf-8'))
})

/** Sync facade of assetRegistryPathEffect. */
export function assetRegistryPath(projectId?: string | null): string {
  return runServerSync(assetRegistryPathEffect(projectId))
}

/** Sync facade of readAssetRegistryEffect. */
export function readAssetRegistry(projectId?: string | null): Record<string, AssetContainer> {
  return runServerSync(readAssetRegistryEffect(projectId))
}

/** Sync facade of writeAssetRegistryEffect. */
export function writeAssetRegistry(registry: Record<string, AssetContainer>, projectId?: string | null): void {
  runServerSync(writeAssetRegistryEffect(registry, projectId))
}

export function assetLabel(id: string, entry: AssetContainer): string {
  if (entry.label?.trim()) return entry.label.trim()
  const fileBase = entry.file
    ? path.basename(entry.file).replace(/\.[^.]+$/, '')
    : id
  return fileBase
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export function assetAvailableForProject(
  entry: AssetContainer,
  projectId?: string | null,
): boolean {
  if (!projectId) return false
  if (!Array.isArray(entry.projectIds) || entry.projectIds.length === 0) return true
  return entry.projectIds.includes(projectId)
}

function projectIdsForEntry(entry: AssetContainer, projectId: string): string[] {
  if (Array.isArray(entry.projectIds) && entry.projectIds.length > 0) return entry.projectIds
  return [projectId]
}

function readScene(projectPaths: ProjectPaths, sceneId: string): SceneJson | null {
  if (!isSceneId(sceneId)) return null
  const file = projectPaths.sceneFile(sceneId)
  if (!existsSync(file)) return null
  try {
    return JSON.parse(readFileSync(file, 'utf-8')) as SceneJson
  } catch {
    return null
  }
}

function pushUsage(
  usage: Map<string, AssetUsageLocation[]>,
  assetId: string | undefined,
  registry: Record<string, AssetContainer>,
  location: AssetUsageLocation,
) {
  if (!assetId || !registry[assetId]) return
  const list = usage.get(assetId) ?? []
  list.push(location)
  usage.set(assetId, list)
}

function collectPropertyUsage(
  value: unknown,
  usage: Map<string, AssetUsageLocation[]>,
  registry: Record<string, AssetContainer>,
  location: AssetUsageLocation,
) {
  if (typeof value === 'string') {
    pushUsage(usage, value, registry, location)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      collectPropertyUsage(item, usage, registry, {
        ...location,
        property: location.property ? `${location.property}.${index}` : String(index),
      }),
    )
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      collectPropertyUsage(child, usage, registry, {
        ...location,
        property: location.property ? `${location.property}.${key}` : key,
      })
    }
  }
}

function collectObjectUsage(
  object: SceneObject,
  usage: Map<string, AssetUsageLocation[]>,
  registry: Record<string, AssetContainer>,
  base: Omit<AssetUsageLocation, 'objectId'>,
) {
  const objectId = object.id
  pushUsage(usage, object.asset, registry, { ...base, objectId })

  for (const slot of object.slots ?? []) {
    pushUsage(usage, slot.asset, registry, {
      ...base,
      objectId,
      slotId: slot.id,
    })
  }

  for (const event of object.events ?? []) {
    if (event.action === 'play-audio') {
      pushUsage(usage, event.target, registry, {
        ...base,
        objectId,
        property: 'event.target',
      })
    }
  }

  if (object.properties) {
    collectPropertyUsage(object.properties, usage, registry, {
      ...base,
      objectId,
      property: 'properties',
    })
  }

  for (const child of object.children ?? []) {
    collectObjectUsage(child, usage, registry, base)
  }
}

export function collectAssetUsage(
  registry = readAssetRegistry(),
  projectId?: string | null,
): Map<string, AssetUsageLocation[]> {
  const usage = new Map<string, AssetUsageLocation[]>()
  for (const descriptor of discoverProjects()) {
    if (projectId && descriptor.id !== projectId) continue
    const project = loadProject(descriptor.id)
    const paths = resolveProjectPaths(descriptor.id)
    if (!project || !paths) continue
    for (const sceneRef of project.scenes ?? []) {
      const scene = readScene(paths, sceneRef.id)
      if (!scene) continue
      for (const object of scene.objects ?? []) {
        collectObjectUsage(object, usage, registry, {
          projectId: descriptor.id,
          sceneId: sceneRef.id,
        })
      }
    }
  }
  return usage
}

export interface AssetLibraryOptions {
  type?: AssetType | null
  projectId?: string | null
  includeUsage?: boolean
}

export const listAssetLibraryEffect = Effect.fn('listAssetLibrary')(function* (options: AssetLibraryOptions = {}) {
  const projectId = selectedProjectId(options.projectId)
  if (!projectId) return [] as AssetLibraryRecord[]
  const registry = yield* readAssetRegistryEffect(projectId)
  return libraryRecords(registry, projectId, options)
})

/** Sync facade of listAssetLibraryEffect, for the React server components. */
export function listAssetLibrary(options: AssetLibraryOptions = {}): AssetLibraryRecord[] {
  return runServerSync(listAssetLibraryEffect(options))
}

function libraryRecords(
  registry: Record<string, AssetContainer>,
  projectId: string,
  options: AssetLibraryOptions,
): AssetLibraryRecord[] {
  const usage = options.includeUsage ? collectAssetUsage(registry, projectId) : new Map<string, AssetUsageLocation[]>()

  return Object.entries(registry)
    .filter(([id, entry]) => ID_RE.test(id) && (!options.type || entry.type === options.type))
    .filter(([, entry]) => assetAvailableForProject(entry, projectId))
    .map(([id, entry]) => {
      const locations = usage.get(id) ?? []
      return {
        ...entry,
        id,
        label: assetLabel(id, entry),
        scope: 'project' as const,
        projectIds: projectIdsForEntry(entry, projectId),
        usageCount: locations.length,
        ...(options.includeUsage ? { usage: locations } : {}),
      }
    })
    .sort((a, b) => a.type.localeCompare(b.type) || a.label.localeCompare(b.label) || a.id.localeCompare(b.id))
}

export function projectAssetUsage(projectId: string): AssetLibraryRecord[] {
  return listAssetLibrary({ projectId, includeUsage: true })
    .map((asset) => ({
      ...asset,
      ...(asset.usage ? { usage: asset.usage.filter((location) => location.projectId === projectId) } : {}),
      usageCount: asset.usage?.filter((location) => location.projectId === projectId).length ?? 0,
    }))
    .filter((asset) => (asset.usageCount ?? 0) > 0)
}
