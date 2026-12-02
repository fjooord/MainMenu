import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Router } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { AssetCreationDropzoneMessage as M, AssetCreationDropzoneNoDeps, CreateAsset } from './AssetCreationDropzone'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

describe('AssetCreationDropzone', () => {
  test('names the asset after its image, creates it and opens it', () =>
    run(
      Effect.gen(function* () {
        const file = new File(['x'], 'badge_art.webp', { type: 'image/webp' })
        const s = yield* Story.make(AssetCreationDropzoneNoDeps, { projectId: 'demo' })
        s.send(M.ChoseSource({ files: [file] }))
        assert.strictEqual(s.model.name, 'badge art')
        s.send(M.SubmittedForm()).expectExact(CreateAsset)
        s.resolve(CreateAsset, M.SucceededCreateAsset({ id: 'badge-art' })).expectExact(Router.Push)
        s.resolve(Router.Push, 'navigated')
      }),
    ))

  test('shows a refused create', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(AssetCreationDropzoneNoDeps, { projectId: 'demo' })
        s.send(M.UpdatedName({ value: 'Badge Art' })).send(M.ChoseSource({ files: [new File(['x'], 'screen.webp')] }))
        assert.strictEqual(s.model.name, 'Badge Art')
        s.send(M.SubmittedForm()).expectExact(CreateAsset)
        s.resolve(CreateAsset, M.FailedCreateAsset({ message: 'Not found' }))
        assert.deepStrictEqual([s.model.pending, s.model.error], [false, 'Not found'])
      }),
    ))
})
