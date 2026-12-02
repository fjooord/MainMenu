import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import type { ScreenWorkspaceData } from '@/features/asset-extraction/types'
import { ApiError } from '../../../../shared/api'
import { ScreenWorkspacePageNoDeps } from './ScreenWorkspacePage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const at = '2026-11-30T12:00:00.000Z'
const workspace: ScreenWorkspaceData = {
  project: { id: 'demo', name: 'Demo', screens: [], createdAt: at, updatedAt: at },
  screen: {
    id: 'title-card',
    projectId: 'demo',
    name: 'Title Card',
    sourceImage: 'source.webp',
    rootNodeId: 'root',
    nodeOrder: ['root'],
    splitOrder: [],
    catalogSuggestions: [],
    createdAt: at,
    updatedAt: at,
  },
  nodes: [],
  splits: [],
}

describe('ScreenWorkspacePage', () => {
  test('titles the page with the screen name and links back to the breakdown', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ScreenWorkspacePageNoDeps, { projectId: 'demo', screenId: 'title-card' })
        s.loaded('workspace', workspace)
          .expect(HtmlLocator.role('heading', { name: 'Title Card' })).toExist()
          .expect(HtmlLocator.role('link', { name: 'Screen Breakdown' })).toHaveAttributes({ href: '/projects/demo/screen-breakdown' })
      }),
    ))

  test('shows the 404 view when the screen is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ScreenWorkspacePageNoDeps, { projectId: 'demo', screenId: 'gone' })
        s.loadFailed('workspace', new ApiError({ status: 404, message: 'Not found' })).expect(Locator.text('This page could not be found.')).toExist()
      }),
    ))
})
