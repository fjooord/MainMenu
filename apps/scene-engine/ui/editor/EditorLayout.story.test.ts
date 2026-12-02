import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { EditorLayoutMessage as M, EditorLayout } from './EditorLayout'
import { EditorProviderMessage, EditorProviderNoDeps } from './EditorProvider'
import { run, shared } from './testing/editorFixture'

describe('EditorLayout', () => {
  test('a link held for unsaved changes goes to the provider, which asks before leaving', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(EditorLayout, { projectId: 'demo', sceneId: 'title' })
        s.shared(EditorProviderNoDeps, shared({ dirty: true }))
        s.send(M.ClickedLinkWithUnsavedChanges({ href: '/projects/demo' })).sent(
          EditorProviderNoDeps,
          EditorProviderMessage.ClickedLinkWithUnsavedChanges({ href: '/projects/demo' }),
        )
      }),
    ))
})
