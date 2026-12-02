import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Router } from '@effect/ui'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { AppRoute } from '../../routes'
import { ScenePageMessage as M, ScenePageNoDeps } from './ScenePage'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

const routeOf = (s: { readonly pending: ReadonlyArray<{ readonly command: { readonly args: unknown } }> }) => {
  const args = s.pending.at(-1)?.command.args
  assert.ok(args && typeof args === 'object' && 'route' in args)
  return args.route
}

describe('ScenePage', () => {
  test('Exit goes back to returnTo; without it, to the project', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ScenePageNoDeps, { id: 'title', projectId: 'demo', returnTo: '/projects/demo/assets' })
        s.keepPending('scene').keepPending('project')
        s.send(M.ClickedExit()).expectExact(Router.Push)
        assert.deepStrictEqual(routeOf(s), AppRoute.ProjectAssets({ params: { projectId: 'demo' }, search: {} }))
        s.resolve(Router.Push, 'navigated')
        const t = yield* Story.make(ScenePageNoDeps, { id: 'title', projectId: 'demo', returnTo: '//evil.example' })
        t.keepPending('scene').keepPending('project')
        t.send(M.PressedEscape()).expectExact(Router.Push)
        assert.deepStrictEqual(routeOf(t), AppRoute.Project({ params: { projectId: 'demo' } }))
        t.resolve(Router.Push, 'navigated')
      }),
    ))

  test("a scene's own link opens that scene in the preview, keeping the project and returnTo", () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ScenePageNoDeps, { id: 'title', projectId: 'demo', returnTo: '/' })
        s.keepPending('scene').keepPending('project')
        s.send(M.RequestedScene({ sceneId: 'menu' })).expectExact(Router.Push)
        assert.deepStrictEqual(routeOf(s), AppRoute.Scene({ params: { id: 'menu' }, search: { project: 'demo', returnTo: '/' } }))
        s.resolve(Router.Push, 'navigated')
      }),
    ))
})
