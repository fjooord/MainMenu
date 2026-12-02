import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import { ProjectSettingsFormMessage as M, ProjectSettingsFormNoDeps, SaveProjectSettings } from './ProjectSettingsForm'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))
const props = { initialFavicon: '', initialTitle: 'Demo', projectId: 'demo' }

describe('ProjectSettingsForm', () => {
  test('saves the typed title and favicon, then shows what the server kept', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ProjectSettingsFormNoDeps, props)
        s.send(M.UpdatedTitle({ value: 'Demo Project' })).send(M.UpdatedFavicon({ value: '/assets/image/badge.svg' })).send(M.SubmittedForm())
        s.expectExact(SaveProjectSettings)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo', title: 'Demo Project', favicon: '/assets/image/badge.svg', file: null })
        assert.strictEqual(s.model.status, 'submitting')
        s.resolve(SaveProjectSettings, M.SucceededSaveSettings({ title: 'Demo Project', favicon: '/assets/image/badge.svg' }))
        assert.deepStrictEqual([s.model.status, s.model.message], ['success', 'Saved website settings.'])
      }),
    ))

  test('sends a chosen favicon file, and keeps its uploaded path when the save is refused', () =>
    run(
      Effect.gen(function* () {
        const file = new File(['x'], 'icon.png', { type: 'image/png' })
        const s = yield* Story.make(ProjectSettingsFormNoDeps, props)
        s.send(M.ChoseFavicon({ files: [file] })).send(M.SubmittedForm()).expectExact(SaveProjectSettings)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo', title: 'Demo', favicon: '', file })
        s.resolve(SaveProjectSettings, M.FailedSaveSettings({ message: 'Settings save failed: 500', favicon: '/assets/image/icon.png' }))
        assert.deepStrictEqual([s.model.status, s.model.message, s.model.favicon], ['error', 'Settings save failed: 500', '/assets/image/icon.png'])
      }),
    ))
})
