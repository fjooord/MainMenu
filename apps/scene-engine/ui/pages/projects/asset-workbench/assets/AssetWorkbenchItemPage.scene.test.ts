import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../../../shared/api'
import { AssetWorkbenchItemPageNoDeps } from './AssetWorkbenchItemPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const at = '2026-11-30T12:00:00.000Z'
const record = {
  id: 'button',
  projectId: 'demo',
  name: 'Button',
  sourceImage: 'source.png',
  componentHtml: '<button>Play</button>',
  componentCss: '',
  renderImage: null,
  promotedAssetId: null,
  createdAt: at,
  updatedAt: at,
}

describe('AssetWorkbenchItemPage', () => {
  test('shows the item name and id with links to the workbench and the assets', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(AssetWorkbenchItemPageNoDeps, { projectId: 'demo', assetId: 'button' })
        s.loaded('record', record)
          .expect(HtmlLocator.role('heading', { name: 'Button' })).toExist()
          .expect(HtmlLocator.role('link', { name: 'Asset Workbench' })).toHaveAttributes({ href: '/projects/demo/asset-workbench' })
          .expect(HtmlLocator.role('link', { name: 'Assets' })).toHaveAttributes({ href: '/projects/demo/assets' })
      }),
    ))

  test('shows the 404 view when the item is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(AssetWorkbenchItemPageNoDeps, { projectId: 'demo', assetId: 'gone' })
        s.loadFailed('record', new ApiError({ status: 404, message: 'Not found' })).expect(Locator.text('This page could not be found.')).toExist()
      }),
    ))
})
