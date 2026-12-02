import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { LayerFormMessage as M, LayerFormNoDeps } from './LayerForm'

const form = Effect.gen(function* () {
  const s = yield* Story.make(LayerFormNoDeps, { path: '0' })
  return s.shared(EditorProviderNoDeps, shared({ selectedPath: '0' }))
})

describe('LayerForm', () => {
  test('a typed name is written on Enter, trimmed, and only when it changed', () =>
    run(
      Effect.gen(function* () {
        const s = yield* form
        s.send(M.UpdatedName({ name: ' Big ' }))
        s.send(M.PressedKeyInName({ key: 'Enter' })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch: { name: 'Big' } }))
        assert.strictEqual(s.model.draftName, null)
        s.send(M.UpdatedName({ name: 'Headline' })).send(M.BlurredName())
        assert.strictEqual(s.current.sent.length, 0)
        s.send(M.UpdatedName({ name: 'X' })).send(M.PressedKeyInName({ key: 'Escape' }))
        assert.strictEqual(s.model.draftName, null)
      }),
    ))

  test('with the height on auto and a known ratio, a new width sets both', () =>
    run(
      Effect.gen(function* () {
        const s = yield* form
        s.send(M.CompletedResolveAspectRatio({ ratio: 2 }))
        s.send(M.ChangedWidth({ width: 30 })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch: { transform: { width: 30, height: 20 } } }))
      }),
    ))

  test('Fill clears the position and size; a field edit writes its dotted key', () =>
    run(
      Effect.gen(function* () {
        const s = yield* form
        s.send(M.ToggledFill({ fill: true })).sent(
          EditorProviderNoDeps,
          EditorProviderMessage.EditedLayer({ path: '0', patch: { transform: { mode: 'fill', x: undefined, y: undefined, width: undefined, height: undefined, anchor: undefined } } }),
        )
        s.send(M.EditedField({ key: 'appearance.opacity', value: 0.5 })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch: { appearance: { opacity: 0.5 } } }))
        s.send(M.EditedSchemaProperty({ key: 'repeat_x', value: 2.6 })).sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayer({ path: '0', patch: { properties: { repeat_x: 3 } } }))
      }),
    ))

  test('a section toggles from its default, and one description shows at a time', () =>
    run(
      Effect.gen(function* () {
        const s = yield* form
        s.send(M.ToggledSection({ id: 'media', byDefault: true }))
        assert.deepStrictEqual(s.model.sectionOpen, { media: false })
        s.send(M.ToggledDescription({ id: 'a' })).send(M.ToggledDescription({ id: 'b' }))
        assert.strictEqual(s.model.openDescription, 'b')
        s.send(M.DismissedDescription())
        assert.strictEqual(s.model.openDescription, null)
      }),
    ))
})
