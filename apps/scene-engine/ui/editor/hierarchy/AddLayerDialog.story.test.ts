import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { AddLayerDialogEvents as E, AddLayerDialogMessage as M, AddLayerDialog } from './AddLayerDialog'

describe('AddLayerDialog', () => {
  test('Group adds a group at once; Image waits for an asset pick', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(AddLayerDialog, { parentPath: '' })
        s.shared(EditorProviderNoDeps, shared({ registry: { badge: { type: 'image', file: '/assets/image/badge.svg' } } as never }))
        // The scene has a layer with id 'group' already, so the new one is 'group-2'.
        s.send(M.ClickedType({ type: 'group' }))
        assert.strictEqual(s.current.emitted.length, 1)
        s.emitted(E.Picked({ layer: { id: 'group-2', name: 'Group', type: 'group', transform: { mode: 'fill' }, children: [] } }))
        s.send(M.ClickedType({ type: 'image' }))
        assert.strictEqual(s.model.selectedType, 'image')
        s.send(M.ClickedAsset({ assetId: 'badge' }))
        const [picked] = s.current.emitted
        assert.ok(picked && picked._tag === 'Picked' && picked.layer.asset === 'badge')
        s.emitted(picked)
      }),
    ))

  test('the backdrop and the close button ask to close; a press inside does not', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(AddLayerDialog, { parentPath: '1' })
        s.shared(EditorProviderNoDeps, shared())
        s.send(M.PressedPanel())
        assert.strictEqual(s.current.emitted.length, 0)
        s.send(M.PressedBackdrop()).emitted(E.RequestedClose())
        s.send(M.ClickedClose()).emitted(E.RequestedClose())
      }),
    ))
})
