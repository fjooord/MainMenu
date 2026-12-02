import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../../shared/api'
import { ComponentWorkbenchPageNoDeps } from './ComponentWorkbenchPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const notFound = Locator.text('This page could not be found.')

describe('ComponentWorkbenchPage', () => {
  test('lists the component modules and links the scene editor at the entry scene', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ComponentWorkbenchPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, components: [{ id: 'menu', label: 'Main Menu', dir: 'modules/menu' }] })
          .expect(Locator.text('Main Menu')).toExist()
          .expect(Locator.text('modules/menu')).toExist()
          .expect(HtmlLocator.role('link', { name: 'Scene Editor' })).toHaveAttributes({ href: '/editor?project=demo&scene=title' })
      }),
    ))

  test('says when no module is registered, and shows the 404 view when the project is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ComponentWorkbenchPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, components: [] }).expect(Locator.text('No component modules are registered for this project yet.')).toExist()
        const missing = yield* HtmlScene.make(ComponentWorkbenchPageNoDeps, { projectId: 'gone' })
        missing.loadFailed('page', new ApiError({ status: 404, message: 'Not found' })).expect(notFound).toExist()
      }),
    ))
})
