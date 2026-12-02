import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Component } from '@effect/ui'
import { Html } from '@effect/ui/html'
import { Scene } from '@effect/ui/testing'
import { Effect } from 'effect'
import type { SceneJson } from '@/types/scene'
import { EditorProviderMessage as M, EditorProviderNoDeps, ExportProject, LoadComponentSchema, LoadScene } from './EditorProvider'
import { run, scene } from './testing/editorFixture'

const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const registry = { menu: { type: 'component', path: '/modules/menu.js' } } as const
const withComponent: SceneJson = { ...scene, objects: [...scene.objects, { id: 'm', type: 'component', asset: 'menu', transform: { mode: 'fill' } }] }

const provider = Scene.make(EditorProviderNoDeps, { projectId: 'demo', sceneId: 'title' }, { elements: Html, view: (_parts, h) => h.p.children('editor') })

describe('EditorProvider', () => {
  test('loads the scene, then the property schema of each component the scene uses', () =>
    run(
      Effect.gen(function* () {
        const s = yield* provider
        s.expectExact(LoadScene)
        assert.deepStrictEqual(s.pending[0]?.command.args, { projectId: 'demo', sceneId: 'title' })
        s.resolve(LoadScene, M.SucceededLoadScene({ scene: withComponent, project, registry })).expectExact(LoadComponentSchema)
        assert.deepStrictEqual(s.pending[0]?.command.args, { assetId: 'menu', modulePath: '/modules/menu.js' })
        s.resolve(LoadComponentSchema, M.CompletedLoadComponentSchema({ assetId: 'menu', schema: null }))
      }),
    ))

  test('Save from the desktop menu or Ctrl+S does nothing while the scene is saved; Export runs for the project', () =>
    run(
      Effect.gen(function* () {
        const s = yield* provider
        s.resolve(LoadScene, M.SucceededLoadScene({ scene, project, registry: null }))
        const [menu, keys] = s.current.subscriptions()
        assert.ok(menu && keys)
        s.subscription(menu, M.ReceivedMenuCommand({ command: 'save-scene' })).expectNone()
        s.subscription(keys, M.PressedSaveShortcut()).expectNone()
        s.subscription(menu, M.ReceivedMenuCommand({ command: 'export-project' })).expectExact(ExportProject)
        assert.deepStrictEqual(s.pending[0]?.command.args, { projectId: 'demo' })
        s.resolve(ExportProject, Component.noop)
      }),
    ))
})
