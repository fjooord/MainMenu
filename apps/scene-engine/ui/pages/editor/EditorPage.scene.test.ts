import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { HtmlScene } from '@effect/ui/html/testing'
import { Effect, type Scope } from 'effect'
import { EditorPageNoDeps } from './EditorPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))

describe('EditorPage', () => {
  test('hands the URL project and scene to the editor, with or without a project', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(EditorPageNoDeps, { projectId: 'demo', sceneId: 'title' })
        assert.deepStrictEqual(s.root.props, { projectId: 'demo', sceneId: 'title' })
        const loose = yield* HtmlScene.make(EditorPageNoDeps, { projectId: null, sceneId: 'title' })
        assert.deepStrictEqual(loose.root.props, { projectId: null, sceneId: 'title' })
      }),
    ))
})
