import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Router } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { CreateScreen, CreateScreenFormMessage as M, CreateScreenFormNoDeps } from './CreateScreenForm'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

describe('CreateScreenForm', () => {
  test('adds the screen and opens its tree', () =>
    run(
      Effect.gen(function* () {
        const file = new File(['x'], 'screen.webp', { type: 'image/webp' })
        const s = yield* Story.make(CreateScreenFormNoDeps, { projectId: 'demo' })
        s.send(M.SubmittedForm())
        assert.strictEqual(s.pending.length, 0)
        s.send(M.UpdatedName({ value: 'Lobby' })).send(M.ChoseSource({ files: [file] })).send(M.SubmittedForm()).expectExact(CreateScreen)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo', name: 'Lobby', file })
        s.resolve(CreateScreen, M.SucceededCreateScreen({ id: 'lobby' })).expectExact(Router.Push)
        s.resolve(Router.Push, 'navigated')
      }),
    ))

  test('shows a refused screen', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(CreateScreenFormNoDeps, { projectId: 'demo' })
        s.send(M.UpdatedName({ value: 'Lobby' })).send(M.ChoseSource({ files: [new File(['x'], 'a.webp')] })).send(M.SubmittedForm())
        s.expectExact(CreateScreen).resolve(CreateScreen, M.FailedCreateScreen({ message: 'Screen creation failed.' }))
        assert.deepStrictEqual([s.model.pending, s.model.error], [false, 'Screen creation failed.'])
      }),
    ))
})
