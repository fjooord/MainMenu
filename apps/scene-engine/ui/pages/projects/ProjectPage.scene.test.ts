import { describe, test } from 'node:test'
import { HtmlLocator, HtmlScene } from '@effect/ui/html/testing'
import { Locator } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ApiError } from '../../shared/api'
import { ProjectPageNoDeps } from './ProjectPage'

const run = <A, E>(scene: Effect.Effect<A, E, Scope.Scope>) => Effect.runPromise(Effect.scoped(scene))
const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 } }
const notFound = Locator.text('This page could not be found.')

describe('ProjectPage', () => {
  test('lists the scenes with Preview and Edit links, marks the entry, and links the build flow', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ProjectPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, scenes: [{ id: 'title', name: 'Title', objectCount: 1, isEntry: true }] })
          .expect(HtmlLocator.role('heading', { name: 'Demo' })).toExist()
          .expect(Locator.text('Entry')).toExist()
          .expect(Locator.text('title / 1 object')).toExist()
          .expect(HtmlLocator.role('link', { name: 'Preview' })).toHaveAttributes({ href: '/scenes/title?project=demo&returnTo=%2Fprojects%2Fdemo' })
          .expect(HtmlLocator.role('link', { name: 'Edit' })).toHaveAttributes({ href: '/editor?project=demo&scene=title' })
          .expect(HtmlLocator.role('link', { name: /^Screen Breakdown/ })).toHaveAttributes({ href: '/projects/demo/screen-breakdown' })
      }),
    ))

  test('says when the project has no scenes, and shows the 404 view when it is missing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* HtmlScene.make(ProjectPageNoDeps, { projectId: 'demo' })
        s.loaded('page', { project, scenes: [] }).expect(Locator.text('No scenes found in this project workspace.')).toExist()
        const missing = yield* HtmlScene.make(ProjectPageNoDeps, { projectId: 'gone' })
        missing.loadFailed('page', new ApiError({ status: 404, message: 'Not found' })).expect(notFound).toExist()
      }),
    ))
})
