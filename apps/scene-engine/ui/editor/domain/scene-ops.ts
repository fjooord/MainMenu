/**
 * The editor's scene edits as pure functions. Each one takes the scene and
 * returns a new scene, or the same scene when the edit does not apply. They
 * are the old zustand store's mutations (app/_engine/store/editor-store.ts),
 * and EditorProvider's update is their one caller.
 */
import { Schema } from 'effect'
import type { SceneJson } from '@/types/scene'

type Json = Record<string, unknown>

const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A scene as the API sends it. Scene files are the editor's own output, so only the shape is checked. */
export const SceneDoc = Schema.declare((value: unknown): value is SceneJson => isRecord(value) && Array.isArray(value.objects), {
  identifier: 'SceneDoc',
})

/** A layer, read as plain data. */
export const LayerDoc = Schema.declare((value: unknown): value is Json => isRecord(value), { identifier: 'LayerDoc' })

/** A JSON object of fields to merge into a layer or a scene. */
export const Patch = Schema.Record(Schema.String, Schema.Unknown)
export type Patch = typeof Patch.Type

const parsePath = (path: string): Array<number> => path.split('.children.').map(Number)

const childrenOf = (layer: Json, create: boolean): Array<unknown> | null => {
  if (Array.isArray(layer.children)) return layer.children
  if (!create) return null
  const children: Array<unknown> = []
  layer.children = children
  return children
}

/** The array that holds the layer at `path` in `scene` (a copy you may change), and the layer's index in it. */
const parentContainer = (scene: SceneJson, path: string, create = false): { container: Array<unknown> | null; index: number } => {
  const parts = parsePath(path)
  const objects: Array<unknown> = scene.objects
  if (parts.length === 1) return { container: objects, index: parts[0] ?? -1 }
  let layer = objects[parts[0] ?? -1]
  for (let i = 1; i < parts.length - 1; i++) {
    if (!isRecord(layer)) return { container: null, index: -1 }
    const children = childrenOf(layer, create)
    if (!children) return { container: null, index: -1 }
    layer = children[parts[i] ?? -1]
  }
  if (!isRecord(layer)) return { container: null, index: -1 }
  return { container: childrenOf(layer, create), index: parts[parts.length - 1] ?? -1 }
}

const container = (scene: SceneJson, parentPath: string): Array<unknown> | null => {
  const objects: Array<unknown> = scene.objects
  if (parentPath === '') return objects
  const parts = parsePath(parentPath)
  let layer = objects[parts[0] ?? -1]
  for (let i = 1; i < parts.length; i++) {
    if (!isRecord(layer)) return null
    layer = childrenOf(layer, true)?.[parts[i] ?? -1]
  }
  return isRecord(layer) ? childrenOf(layer, true) : null
}

/** Merges `patch` into `target`: nested objects merge, everything else replaces. */
export const deepMerge = (target: unknown, patch: Json): unknown => {
  if (!isRecord(target)) return patch
  const out: Json = { ...target }
  for (const [key, value] of Object.entries(patch)) {
    const current = out[key]
    out[key] = isRecord(value) && isRecord(current) ? deepMerge(current, value) : value
  }
  return out
}

const setDotted = (target: Json, dottedKey: string, value: unknown): void => {
  const keys = dottedKey.split('.').filter(Boolean)
  const last = keys.pop()
  if (last === undefined) return
  let cursor = target
  for (const key of keys) {
    const next = cursor[key]
    if (!isRecord(next)) cursor[key] = {}
    const advanced = cursor[key]
    if (!isRecord(advanced)) return
    cursor = advanced
  }
  if (value === undefined) delete cursor[last]
  else cursor[last] = value
}

/** Runs `edit` on a deep copy of the layer at `path`. Returns the scene unchanged when the path does not resolve. */
const editLayer = (scene: SceneJson, path: string, edit: (layers: Array<unknown>, index: number) => boolean): SceneJson => {
  const next = structuredClone(scene)
  const { container: layers, index } = parentContainer(next, path)
  if (!layers || layers[index] == null) return scene
  return edit(layers, index) ? next : scene
}

/** The layer at `path`, or null. */
export const resolveLayer = (scene: SceneJson, path: string): Json | null => {
  const [first = Number.NaN, ...rest] = parsePath(path)
  const objects: Array<unknown> = scene.objects
  let current = objects[first]
  for (const index of rest) {
    if (!isRecord(current) || !Array.isArray(current.children)) return null
    current = current.children[index]
  }
  return isRecord(current) ? current : null
}

export const mergeIntoScene = (scene: SceneJson, patch: Patch): SceneJson => {
  const merged = deepMerge(scene, patch)
  return isRecord(merged) && Array.isArray(merged.objects) ? Object.assign(structuredClone(scene), merged) : scene
}

export const mergeIntoLayer = (scene: SceneJson, path: string, patch: Patch): SceneJson =>
  editLayer(scene, path, (layers, index) => {
    layers[index] = deepMerge(layers[index], patch)
    return true
  })

export const setLayerProperty = (scene: SceneJson, path: string, dottedKey: string, value: unknown): SceneJson =>
  editLayer(scene, path, (layers, index) => {
    const layer = layers[index]
    if (!isRecord(layer)) return false
    setDotted(layer, dottedKey, value)
    return true
  })

export const setLayerAsset = (scene: SceneJson, path: string, assetId: string): SceneJson =>
  editLayer(scene, path, (layers, index) => {
    const layer = layers[index]
    if (!isRecord(layer)) return false
    layer.asset = assetId
    return true
  })

export const setSlotAsset = (scene: SceneJson, path: string, slotIndex: number, assetId: string): SceneJson =>
  editLayer(scene, path, (layers, index) => {
    const layer = layers[index]
    if (!isRecord(layer)) return false
    const slots: Array<unknown> = Array.isArray(layer.slots) ? [...layer.slots] : []
    const slot = slots[slotIndex]
    if (!isRecord(slot)) return false
    slots[slotIndex] = { ...slot, asset: assetId }
    layer.slots = slots
    return true
  })

export const insertLayer = (scene: SceneJson, parentPath: string, index: number, layer: Json): SceneJson => {
  const next = structuredClone(scene)
  const layers = container(next, parentPath)
  if (!layers) return scene
  layers.splice(Math.max(0, Math.min(index, layers.length)), 0, layer)
  return next
}

export const removeLayer = (scene: SceneJson, path: string): SceneJson =>
  editLayer(scene, path, (layers, index) => {
    layers.splice(index, 1)
    return true
  })

export const moveLayer = (scene: SceneJson, fromPath: string, toPath: string): SceneJson => {
  if (!fromPath || !toPath || fromPath === toPath) return scene
  if (toPath.startsWith(`${fromPath}.children.`)) return scene
  const next = structuredClone(scene)
  const from = parentContainer(next, fromPath)
  if (!from.container || from.container[from.index] == null) return scene
  const to = parentContainer(next, toPath, true)
  if (!to.container) return scene
  const [layer] = from.container.splice(from.index, 1)
  let toIndex = to.index
  if (from.container === to.container && from.index < to.index) toIndex -= 1
  to.container.splice(Math.max(0, Math.min(toIndex, to.container.length)), 0, layer)
  return next
}

/** `{ a: { b: value } }` for the key `a.b`. */
export const patchFromDottedKey = (dottedKey: string, value: unknown): Patch => {
  const keys = dottedKey.split('.')
  const last = keys.pop() ?? ''
  const root: Json = {}
  let cursor = root
  for (const key of keys) {
    const next: Json = {}
    cursor[key] = next
    cursor = next
  }
  cursor[last] = value
  return root
}

/** The path of each ancestor of `path` and of `path` itself, outermost first. */
export const hitStack = (path: string): Array<string> => {
  const parts = path.split('.children.')
  return parts.map((_, i) => parts.slice(0, i + 1).join('.children.'))
}

/** The path of child `index` under `parentPath` ('' is the top level). */
export const childPath = (parentPath: string, index: number): string => (parentPath === '' ? String(index) : `${parentPath}.children.${index}`)

export const isPathLocked = (scene: SceneJson, path: string): boolean => resolveLayer(scene, path)?.locked === true

export const layerName = (layer: Json): string => (typeof layer.name === 'string' ? layer.name : String(layer.id))
