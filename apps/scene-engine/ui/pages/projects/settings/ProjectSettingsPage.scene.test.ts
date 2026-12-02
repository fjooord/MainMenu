import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../../shared/api'
import { ProjectSettingsPageNoDeps } from './ProjectSettingsPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const notFound = Locator.text('This page could not be found.')

describe('ProjectSettingsPage', () => {
  test('shows the website settings under a link back to the project', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ProjectSettingsPageNoDeps, { projectId: 'demo' })
        s.loaded('project', project)
          .expect(HtmlLocator.role('heading', { name: 'Settings' })).toExist()
          .expect(HtmlLocator.role('heading', { name: 'Website' })).toExist()
          .expect(HtmlLocator.role('link', { name: 'Demo' })).toHaveAttributes({ href: '/projects/demo' })
      }),
    ))

  test('shows the 404 view when the project is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ProjectSettingsPageNoDeps, { projectId: 'gone' })
        s.loadFailed('project', new ApiError({ status: 404, message: 'Not found' })).expect(notFound).toExist()
      }),
    ))
})
