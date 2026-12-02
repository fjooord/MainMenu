/** A small scene and the EditorProvider value around it, for the editor's story tests. */
import type { Component } from '@effect/ui'
import { Effect, type Scope } from 'effect'
import type { SceneJson } from '@/types/scene'
import type { EditorProviderNoDeps } from '../EditorProvider'

export type EditorShared = Component.Shared.Value<typeof EditorProviderNoDeps>

export const scene = {
  id: 'title',
  name: 'Title Screen',
  stage: { width: 1440, height: 1080 },
  objects: [
    { id: 'headline', name: 'Headline', type: 'text', transform: { x: 10, y: 20, width: 'auto', height: 'auto' }, properties: { text: 'HI' } },
    {
      id: 'group',
      name: 'Group',
      type: 'group',
      transform: { mode: 'fill' },
      children: [{ id: 'leaf', name: 'Leaf', type: 'text', transform: { x: 0, y: 0 } }],
    },
  ],
} as SceneJson

export const shared = (overrides: Partial<EditorShared> = {}): EditorShared => ({
  status: 'ready',
  error: null,
  scene,
  project: null,
  registry: null,
  componentSchemas: {},
  selectedPath: null,
  dirty: false,
  saving: false,
  projectId: 'demo',
  sceneId: 'title',
  ...overrides,
})

/** Runs a story with its scope. */
export const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))
