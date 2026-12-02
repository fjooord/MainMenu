import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Component } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ReloadFromServer, ServerRedirectNoDeps } from './ServerRedirect'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

describe('ServerRedirect', () => {
  test('reloads the URL from the server as soon as it mounts, so the server answers the redirect', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ServerRedirectNoDeps, {})
        s.expectExact(ReloadFromServer)
        assert.deepStrictEqual(s.pending[0]?.command.args, {})
        s.resolve(ReloadFromServer, Component.noop)
        assert.strictEqual(s.pending.length, 0)
      }),
    ))
})
