import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../../shared/api'
import { ScreenBreakdownPageNoDeps } from './ScreenBreakdownPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const notFound = Locator.text('This page could not be found.')
const at = '2026-11-30T12:00:00.000Z'

describe('ScreenBreakdownPage', () => {
  test('links each reference screen to its workspace, with its thumbnail', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ScreenBreakdownPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, screens: [{ id: 'title-card', name: 'Title Card', createdAt: at, updatedAt: at }] })
          .expect(HtmlLocator.role('heading', { name: 'Screen Breakdown' })).toExist()
          .expect(HtmlLocator.role('img', { name: 'Title Card' })).toExist()
          .expect(Locator.text('title-card')).toExist()
          .expect(HtmlLocator.role('link', { name: 'Asset Workbench' })).toHaveAttributes({ href: '/projects/demo/asset-workbench' })
      }),
    ))

  test('says when there are no screens, and shows the 404 view when the project is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ScreenBreakdownPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, screens: [] }).expect(Locator.text('No screen breakdowns exist for this project yet.')).toExist()
        const missing = yield* HtmlScene.make(ScreenBreakdownPageNoDeps, { projectId: 'gone' })
        missing.loadFailed('page', new ApiError({ status: 404, message: 'Not found' })).expect(notFound).toExist()
      }),
    ))
})
