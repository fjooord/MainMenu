import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Router } from '@effect/ui'
import { HtmlCommand } from '@effect/ui/html'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { CreateBlankScene, CreateImageBreakdown, CreateSceneFormMessage as M, CreateSceneFormNoDeps } from './CreateSceneForm'

const run = <A>(story: Effect.Effect<A, never, import('effect').Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

describe('CreateSceneForm', () => {
  test('creates a blank scene from the trimmed name, then opens it in the editor', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(CreateSceneFormNoDeps, { projectId: 'demo' })
        s.send(M.ClickedNewScene()).resolve(HtmlCommand.Focus, { found: true }).send(M.UpdatedName({ value: ' Credits ' })).send(M.SubmittedForm()).expectExact(CreateBlankScene)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo', name: 'Credits' })
        assert.strictEqual(s.model.pending, true)
        s.resolve(CreateBlankScene, M.SucceededCreateScene({ id: 'credits' })).expectExact(Router.Push)
        s.resolve(Router.Push, 'navigated')
      }),
    ))

  test('needs a source image in image mode, and shows a refused breakdown', () =>
    run(
      Effect.gen(function* () {
        const file = new File(['x'], 'screen.webp', { type: 'image/webp' })
        const s = yield* Story.make(CreateSceneFormNoDeps, { projectId: 'demo' })
        s.send(M.ClickedNewScene()).resolve(HtmlCommand.Focus, { found: true }).send(M.ClickedMode({ mode: 'image' })).send(M.UpdatedName({ value: 'Lobby' })).send(M.SubmittedForm())
        assert.strictEqual(s.model.error, 'Source image is required.')
        s.send(M.ChoseImage({ files: [file] })).send(M.SubmittedForm()).expectExact(CreateImageBreakdown)
        s.resolve(CreateImageBreakdown, M.FailedCreate({ message: 'Source image is required.' }))
        assert.deepStrictEqual([s.model.pending, s.model.error, s.model.open], [false, 'Source image is required.', true])
      }),
    ))

  test('closing resets the dialog, but not while a create is running', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(CreateSceneFormNoDeps, { projectId: 'demo' })
        s.send(M.ClickedNewScene()).resolve(HtmlCommand.Focus, { found: true }).send(M.ClickedMode({ mode: 'image' })).send(M.UpdatedName({ value: 'Lobby' })).send(M.PressedEscape())
        assert.deepStrictEqual([s.model.open, s.model.mode, s.model.name], [false, 'blank', ''])
        s.send(M.ClickedNewScene()).resolve(HtmlCommand.Focus, { found: true }).send(M.UpdatedName({ value: 'Credits' })).send(M.SubmittedForm()).keepPending(CreateBlankScene).send(M.ClickedClose())
        assert.strictEqual(s.model.open, true)
        s.resolve(CreateBlankScene, M.FailedCreate({ message: 'Scene name is required' }))
      }),
    ))
})
