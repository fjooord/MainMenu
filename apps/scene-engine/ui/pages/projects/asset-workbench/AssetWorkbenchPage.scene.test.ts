import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../../shared/api'
import { AssetWorkbenchPageNoDeps } from './AssetWorkbenchPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const notFound = Locator.text('This page could not be found.')
const item = { id: 'button', name: 'Button', sourceImage: 'source.png', renderImage: null, promotedAssetId: 'button-asset', updatedAt: '2026-11-30T12:00:00.000Z' }

describe('AssetWorkbenchPage', () => {
  test('links each workbench item to its page and marks a published one', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(AssetWorkbenchPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, assets: [item] })
          .expect(HtmlLocator.role('heading', { name: 'Asset Workbench' })).toExist()
          .expect(Locator.text('Published')).toExist()
          .expect(HtmlLocator.role('link', { name: /^Button/ })).toHaveAttributes({ href: '/projects/demo/asset-workbench/assets/button' })
      }),
    ))

  test('says when there are no items, and shows the 404 view when the project is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(AssetWorkbenchPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, assets: [] }).expect(Locator.text('No asset workbench items yet.')).toExist()
        const missing = yield* HtmlScene.make(AssetWorkbenchPageNoDeps, { projectId: 'gone' })
        missing.loadFailed('page', new ApiError({ status: 404, message: 'Not found' })).expect(notFound).toExist()
      }),
    ))
})
