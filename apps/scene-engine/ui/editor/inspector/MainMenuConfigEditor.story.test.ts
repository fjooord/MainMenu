import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { MainMenuConfigEditorMessage as M, MainMenuConfigEditorNoDeps } from './MainMenuConfigEditor'

const config = {
  initial: 'main',
  menus: {
    main: { title: 'Main Menu', items: [{ id: 'play', label: 'Play' }, { id: 'quit', label: 'Quit' }] },
  },
}

const editor = Effect.gen(function* () {
  const s = yield* Story.make(MainMenuConfigEditorNoDeps, { path: '2', properties: { 'menu-config': config } })
  return s.shared(EditorProviderNoDeps, shared())
})

/** The `menu-config` value the next send writes. */
const writtenConfig = (s: { readonly current: { readonly sent: ReadonlyArray<{ readonly message: unknown }> } }) => {
  const message = s.current.sent[0]?.message
  assert.ok(message && typeof message === 'object' && 'key' in message && message.key === 'properties.menu-config' && 'value' in message)
  return message.value as { readonly menus: Record<string, { readonly items?: ReadonlyArray<{ readonly id?: string }> }>; readonly initial: string }
}

describe('MainMenuConfigEditor', () => {
  test('Add Menu writes the new menu, then shows it in the preview', () =>
    run(
      Effect.gen(function* () {
        const s = yield* editor
        s.send(M.ClickedAddMenu())
        assert.ok(writtenConfig(s).menus['new-menu'])
        s.sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayerProperty({ path: '2', key: 'properties.menu-config', value: writtenConfig(s) }))
        s.sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayerProperty({ path: '2', key: 'properties.initial-menu', value: 'new-menu' }))
        assert.strictEqual(s.model.selectedMenu, 'new-menu')
      }),
    ))

  test('Down moves the selected item and keeps it selected', () =>
    run(
      Effect.gen(function* () {
        const s = yield* editor
        s.send(M.ClickedMoveItem({ delta: 1 }))
        assert.deepStrictEqual(writtenConfig(s).menus.main?.items?.map((item) => item.id), ['quit', 'play'])
        s.sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayerProperty({ path: '2', key: 'properties.menu-config', value: writtenConfig(s) }))
        assert.strictEqual(s.model.selectedItemIndex, 1)
        s.send(M.ClickedMoveItem({ delta: 1 }))
        assert.strictEqual(s.current.sent.length, 0)
      }),
    ))

  test('a typed menu id moves the menu on Enter; a taken or unchanged id is dropped', () =>
    run(
      Effect.gen(function* () {
        const s = yield* editor
        s.send(M.UpdatedMenuIdDraft({ value: 'Main' })).send(M.PressedKeyInMenuId({ key: 'Enter' }))
        assert.strictEqual(s.current.sent.length, 0)
        assert.strictEqual(s.model.draftMenuId, null)
        s.send(M.UpdatedMenuIdDraft({ value: 'Title Menu' })).send(M.BlurredMenuId())
        const written = writtenConfig(s)
        assert.deepStrictEqual(Object.keys(written.menus), ['title-menu'])
        assert.strictEqual(written.initial, 'title-menu')
        s.sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayerProperty({ path: '2', key: 'properties.menu-config', value: written }))
        s.sent(EditorProviderNoDeps, EditorProviderMessage.EditedLayerProperty({ path: '2', key: 'properties.initial-menu', value: 'title-menu' }))
      }),
    ))

  test('a subsection toggles from its default', () =>
    run(
      Effect.gen(function* () {
        const s = yield* editor
        s.send(M.ToggledSection({ id: 'Menu Graph/Authoring', byDefault: true }))
        assert.deepStrictEqual(s.model.open, { 'Menu Graph/Authoring': false })
      }),
    ))
})
