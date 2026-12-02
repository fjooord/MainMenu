import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator, Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { AppMessage, AppNoDeps } from './App'
import { AppRoute } from './routes'

const run = <A, E>(story: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const dashboard = AppRoute.Dashboard()
const settings = AppRoute.ProjectSettings({ params: { projectId: 'demo' } })

describe('App', () => {
  test('follows the router to a new route', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(AppNoDeps, { route: dashboard })
        s.send(AppMessage.ChangedRoute({ route: settings }))
        assert.deepStrictEqual(s.model.route, settings)
        s.loaded('project', project)
      }),
    ))

  test('shows the project nav with the current page marked, and the crumbs, on a project route', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(AppNoDeps, { route: settings })
        s.loaded('project', project)
          .expect(HtmlLocator.role('link', { name: 'Settings' })).toHaveAttributes({ href: '/projects/demo/settings', class: 'unity-nav-link active' })
          .expect(HtmlLocator.role('link', { name: 'Overview' })).toHaveAttributes({ href: '/projects/demo', class: 'unity-nav-link' })
          .expect(HtmlLocator.role('link', { name: 'Projects' })).toHaveAttributes({ href: '/', class: 'unity-nav-link' })
          .expect(Locator.inside(Locator.className('unity-crumbs'), Locator.className('unity-crumb'))).toHaveCount(3)
          .expect(Locator.className('unity-current-project')).toHaveText('Demo')
      }),
    ))

  test('shows only the workspace nav on the dashboard', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(AppNoDeps, { route: dashboard })
        s.expect(HtmlLocator.role('link', { name: 'Projects' })).toHaveAttributes({ class: 'unity-nav-link active' })
          .expect(HtmlLocator.role('link', { name: 'Overview' })).toBeAbsent()
      }),
    ))
})
