import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { InspectorPanelMessage as M, InspectorPanel } from './InspectorPanel'

describe('InspectorPanel', () => {
  test('Scene Settings opens, and closes again when the tab changes', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(InspectorPanel, {})
        s.shared(EditorProviderNoDeps, shared())
        s.send(M.ToggledSceneSettings())
        assert.strictEqual(s.model.sceneSettingsOpen, true)
        s.send(M.ClickedTab({ tab: 'global' }))
        assert.deepStrictEqual(s.model, { tab: 'global', sceneSettingsOpen: false })
      }),
    ))

  test('scene name and appearance edits go to the provider', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(InspectorPanel, {})
        s.shared(EditorProviderNoDeps, shared())
        s.send(M.UpdatedSceneName({ name: 'Intro' })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedScene({ patch: { name: 'Intro' } }))
        s.send(M.EditedSceneAppearance({ key: 'hue', value: 0.5 })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedScene({ patch: { appearance: { hue: 0.5 } } }))
      }),
    ))
})
