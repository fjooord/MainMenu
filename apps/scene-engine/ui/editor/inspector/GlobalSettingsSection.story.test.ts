import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { DEFAULT_POST_PROCESSING } from '@/lib/post-processing'
import { EditorProviderMessage, EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { GlobalSettingsSectionMessage as M, GlobalSettingsSection } from './GlobalSettingsSection'

const project = { id: 'demo', name: 'Demo', entry: 'title', scenes: [], stage: { width: 1440, height: 1080 }, postProcessing: DEFAULT_POST_PROCESSING }

describe('GlobalSettingsSection', () => {
  test('a typed vignette color is written only once it is a color, and the field shows the saved one after blur', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(GlobalSettingsSection, {})
        s.shared(EditorProviderNoDeps, shared({ project }))
        s.send(M.UpdatedColorDraft({ color: '#33' }))
        assert.strictEqual(s.model.colorDraft, '#33')
        s.send(M.UpdatedColorDraft({ color: '#336699' })).sent(
          EditorProviderNoDeps,
          EditorProviderMessage.EditedPostProcessing({ settings: { ...DEFAULT_POST_PROCESSING, vignette: { ...DEFAULT_POST_PROCESSING.vignette, color: '#336699' } } }),
        )
        s.send(M.BlurredColorDraft())
        assert.strictEqual(s.model.colorDraft, null)
      }),
    ))

  test('Reset writes the defaults, and a group header closes its group', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(GlobalSettingsSection, {})
        s.shared(EditorProviderNoDeps, shared({ project }))
        s.send(M.ClickedReset()).sent(EditorProviderNoDeps, EditorProviderMessage.EditedPostProcessing({ settings: DEFAULT_POST_PROCESSING }))
        s.send(M.ToggledGroup({ group: 'grain' }))
        assert.deepStrictEqual(s.model.closed, ['grain'])
      }),
    ))
})
