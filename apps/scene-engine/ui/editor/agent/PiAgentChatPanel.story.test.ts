import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { initialAgentState } from '../domain/agent'
import { EditorProviderNoDeps } from '../EditorProvider'
import { run, shared } from '../testing/editorFixture'
import { AbortAgent, GetAgentState, PiAgentChatPanelMessage as M, PiAgentChatPanelNoDeps, SendAgentMessage } from './PiAgentChatPanel'

const panel = Effect.gen(function* () {
  const s = yield* Story.make(PiAgentChatPanelNoDeps, { projectId: 'demo', sceneId: 'title' })
  s.shared(EditorProviderNoDeps, shared({ selectedPath: '0' }))
  return s
})

describe('PiAgentChatPanel', () => {
  test('Enter sends the trimmed draft with the selected layer, and clears the draft', () =>
    run(
      Effect.gen(function* () {
        const s = yield* panel
        s.resolve(GetAgentState, M.SucceededGetAgentState({ state: { ...initialAgentState, thinkingLevel: 'weird' } }))
        assert.strictEqual(s.model.thinkingLevel, 'medium')
        s.send(M.UpdatedDraft({ draft: '  make it red ' })).send(M.PressedEnterInDraft()).expectExact(SendAgentMessage)
        assert.strictEqual(s.model.draft, '')
        const args = s.pending[0]?.command.args
        assert.ok(args && typeof args === 'object' && 'message' in args && 'context' in args)
        assert.strictEqual(args.message, 'make it red')
        assert.deepStrictEqual(args.context, {
          projectId: 'demo',
          sceneId: 'title',
          selectedPath: '0',
          selectedId: 'headline',
          selectedName: 'Headline',
          selectedType: 'text',
          selectedAsset: null,
        })
        s.resolve(SendAgentMessage, M.SucceededCallAgent({ state: { ...initialAgentState, status: 'running' } }))
        assert.strictEqual(s.model.agent.status, 'running')
        s.send(M.ClickedStop()).resolve(AbortAgent, M.SucceededCallAgent({ state: initialAgentState }))
      }),
    ))

  test('with no bridge the panel is unavailable and sends nothing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* panel
        s.resolve(GetAgentState, M.FailedGetAgentState())
        assert.strictEqual(s.model.bridgeAvailable, false)
        s.send(M.UpdatedDraft({ draft: 'hi' })).send(M.ClickedSend()).expectNone()
      }),
    ))
})
