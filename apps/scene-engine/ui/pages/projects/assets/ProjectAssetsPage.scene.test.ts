import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../../shared/api'
import { ProjectAssetsPageNoDeps } from './ProjectAssetsPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const notFound = Locator.text('This page could not be found.')
const asset = { id: 'logo', label: 'Logo', type: 'image' as const, file: 'assets/logo.png', usageCount: 2 }

describe('ProjectAssetsPage', () => {
  test('lists the assets with their usage, and marks the selected type filter', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ProjectAssetsPageNoDeps, { projectId: 'demo', type: 'image' })
        s.loaded('page', { project, assets: [asset] })
          .expect(Locator.text('Logo')).toExist()
          .expect(Locator.text('2 references')).toExist()
          .expect(HtmlLocator.role('link', { name: 'image' })).toHaveAttributes({ href: '/projects/demo/assets?type=image' })
          .expect(HtmlLocator.role('link', { name: 'image' })).toHaveAttributes({ class: /bg-\[#173247\]/ })
          .expect(HtmlLocator.role('link', { name: 'All' })).toHaveAttributes({ href: '/projects/demo/assets' })
          .expect(HtmlLocator.role('link', { name: 'Upload' })).toHaveAttributes({ href: '/projects/demo/assets/upload' })
      }),
    ))

  test('says when no asset matches, and shows the 404 view when the project is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ProjectAssetsPageNoDeps, { projectId: 'demo', type: null })
        s.loaded('page', { project, assets: [{ ...asset, usageCount: 0 }] }).expect(Locator.text('Unused')).toExist()
        const empty = yield* HtmlScene.make(ProjectAssetsPageNoDeps, { projectId: 'demo', type: null })
        empty.loaded('page', { project, assets: [] }).expect(Locator.text('No assets match the current project filter.')).toExist()
        const missing = yield* HtmlScene.make(ProjectAssetsPageNoDeps, { projectId: 'gone', type: null })
        missing.loadFailed('page', new ApiError({ status: 404, message: 'Not found' })).expect(notFound).toExist()
      }),
    ))
})
