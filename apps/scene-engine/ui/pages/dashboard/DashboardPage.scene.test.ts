import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../shared/api'
import { DashboardPageNoDeps } from './DashboardPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))

const demo = { id: 'demo', name: 'Demo', entry: 'title', sceneCount: 2 }

describe('DashboardPage', () => {
  test('lists each project with Preview and Open links, and the catalog warnings', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(DashboardPageNoDeps, {})
        s.loaded('workspace', {
          projects: [demo],
          diagnostics: [{ level: 'warning', code: 'missing-entry', message: 'Project other has no entry scene.' }],
        })
          .expect(HtmlLocator.role('heading', { name: 'Projects' })).toExist()
          .expect(Locator.text('Demo')).toExist()
          .expect(HtmlLocator.role('link', { name: 'Preview' })).toHaveAttributes({ href: '/scenes/title?project=demo&returnTo=%2F' })
          .expect(HtmlLocator.role('link', { name: 'Open' })).toHaveAttributes({ href: '/projects/demo' })
          .expect(Locator.text('Project other has no entry scene.')).toExist()
      }),
    ))

  test('shows the empty list when the workspace fails to load', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(DashboardPageNoDeps, {})
        s.loadFailed('workspace', new ApiError({ status: 500, message: 'boom' }))
          .expect(Locator.text('No projects found.')).toExist()
          .expect(HtmlLocator.role('link', { name: 'Open' })).toBeAbsent()
      }),
    ))
})
