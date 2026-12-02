import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { CanvasPanelMessage as M, CanvasPanel } from './CanvasPanel'

describe('CanvasPanel', () => {
  test('a click picks the outermost layer, and a second click on the same spot goes one level deeper', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(CanvasPanel, {})
        s.shared(EditorProviderNoDeps, shared())
        s.send(M.ClickedStage({ path: '1.children.0', x: 100, y: 100 })).sent(EditorProviderNoDeps, EditorProviderMessage.PickedLayer({ path: '1' }))
        s.shared(EditorProviderNoDeps, shared({ selectedPath: '1' }))
        s.send(M.ClickedStage({ path: '1.children.0', x: 102, y: 101 })).sent(EditorProviderNoDeps, EditorProviderMessage.PickedLayer({ path: '1.children.0' }))
        s.send(M.ClickedStage({ path: null, x: 5, y: 5 })).sent(EditorProviderNoDeps, EditorProviderMessage.ClearedSelection())
        assert.strictEqual(s.model.drillCursor, null)
      }),
    ))

  test('a drag, a handle drag and a nudge each edit the layer', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(CanvasPanel, {})
        s.shared(EditorProviderNoDeps, shared())
        const patch = { transform: { x: 12, y: 20 } }
        s.send(M.DraggedLayer({ path: '0', patch })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch }))
        s.send(M.ResizedLayer({ path: '0', patch })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch }))
        s.send(M.NudgedLayer({ path: '0', patch })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch }))
        s.send(M.MeasuredFrame({ width: 720, height: 540 }))
        assert.deepStrictEqual(s.model.frame, { width: 720, height: 540 })
      }),
    ))
})
