import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { HierarchyPanelMessage as M, HierarchyPanel } from './HierarchyPanel'

const story = Effect.gen(function* () {
  const s = yield* Story.make(HierarchyPanel, { projectId: 'demo', sceneId: 'title' })
  return s.shared(EditorProviderNoDeps, shared())
})

describe('HierarchyPanel', () => {
  test('a row click picks the layer, and the toggle collapses and expands it', () =>
    run(
      Effect.gen(function* () {
        const s = yield* story
        s.send(M.ClickedRow({ path: '1' })).sent(EditorProviderNoDeps, EditorProviderMessage.PickedLayer({ path: '1' }))
        s.send(M.ClickedRowToggle({ path: '1' }))
        assert.deepStrictEqual(s.model.collapsed, ['1'])
        s.send(M.ClickedRowToggle({ path: '1' }))
        assert.deepStrictEqual(s.model.collapsed, [])
      }),
    ))

  test('the lock button flips the layer lock', () =>
    run(
      Effect.gen(function* () {
        const s = yield* story
        s.send(M.ClickedRowLock({ path: '0' })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch: { locked: true } }))
      }),
    ))

  test('a drop moves the layer before, after or into the row', () =>
    run(
      Effect.gen(function* () {
        const s = yield* story
        s.send(M.DraggedOverRow({ path: '1', region: 'into' }))
        assert.deepStrictEqual(s.model.dropIndicator, { path: '1', region: 'into' })
        s.send(M.DroppedOnRow({ path: '1', region: 'into', fromPath: '0' }))
          .sent(EditorProviderNoDeps, EditorProviderMessage.MovedLayer({ fromPath: '0', toPath: '1.children.1' }))
        assert.strictEqual(s.model.dropIndicator, null)
        s.send(M.DroppedOnRow({ path: '0', region: 'after', fromPath: '1' })).sent(EditorProviderNoDeps, EditorProviderMessage.MovedLayer({ fromPath: '1', toPath: '1' }))
      }),
    ))

  test('Add child opens the dialog at the end of the group, expanded, and a pick adds the layer there', () =>
    run(
      Effect.gen(function* () {
        const s = yield* story
        s.send(M.ClickedRowToggle({ path: '1' })).send(M.ClickedAddChild({ path: '1' }))
        assert.deepStrictEqual(s.model.addTarget, { parentPath: '1', insertIndex: 1 })
        assert.deepStrictEqual(s.model.collapsed, [])
        s.send(M.PickedLayerInAddDialog({ layer: { id: 'text', type: 'text' } })).sent(
          EditorProviderNoDeps,
          EditorProviderMessage.AddedLayer({ parentPath: '1', index: 1, layer: { id: 'text', type: 'text' } }),
        )
        assert.strictEqual(s.model.addTarget, null)
      }),
    ))
})
