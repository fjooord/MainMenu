import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import type { ScreenWorkspaceData, SplitPromptDraft } from '@/features/asset-extraction/types'
import {
  ConfirmDeleteSplit,
  ConfirmSplit,
  DeleteSplit,
  DraftSplit,
  FinalizeNode,
  ScreenWorkspaceMessage as M,
  ScreenWorkspaceNoDeps,
} from './ScreenWorkspace'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))
const props = { projectId: 'demo', screenId: 'title-card' }
const draft: SplitPromptDraft = {
  parentNodeId: 'split-001-target',
  instruction: 'extract the title text',
  targetPrompt: 'Keep only the title text.',
  residualPrompt: 'Remove the title text.',
  source: 'model',
  model: 'stub',
  createdAt: '2026-11-30T12:00:00.000Z',
}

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

describe('ScreenWorkspace', () => {
  test('drafts the prompts, lets the user edit them, then confirms and selects the new target', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ScreenWorkspaceNoDeps, props)
        s.loaded('workspace', workspace)
        s.send(M.ClickedNode({ nodeId: 'split-001-target' })).send(M.UpdatedInstruction({ value: 'extract the title text' }))
        s.send(M.SubmittedSplit({ nodeId: 'split-001-target', hasSplit: false })).expectExact(DraftSplit)
        s.resolve(DraftSplit, M.SucceededDraftSplit({ draft }))
        s.send(M.UpdatedTargetPrompt({ value: 'Keep only the title, centered.' }))
        assert.strictEqual(s.model.draft?.targetPrompt, 'Keep only the title, centered.')
        s.send(M.SubmittedSplit({ nodeId: 'split-001-target', hasSplit: false })).expectExact(ConfirmSplit)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, {
          ...props,
          parentNodeId: 'split-001-target',
          instruction: 'extract the title text',
          targetPrompt: 'Keep only the title, centered.',
          residualPrompt: 'Remove the title text.',
        })
        s.resolve(ConfirmSplit, M.SucceededConfirmSplit({ selectNodeId: 'split-002-target' }))
        s.loaded('workspace', workspace)
        assert.deepStrictEqual([s.model.selectedNodeId, s.model.instruction, s.model.draft, s.model.pending], ['split-002-target', '', null, false])
      }),
    ))

  test('refuses a second split, and selecting a node drops the draft', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ScreenWorkspaceNoDeps, props)
        s.loaded('workspace', workspace)
        s.send(M.UpdatedInstruction({ value: 'extract it' })).send(M.SubmittedSplit({ nodeId: 'root', hasSplit: true }))
        assert.strictEqual(s.model.error, 'This image already has a split. Select its target or residual child to continue.')
        assert.strictEqual(s.pending.length, 0)
        s.send(M.ClickedNode({ nodeId: 'split-001-residual' }))
        assert.deepStrictEqual([s.model.selectedNodeId, s.model.error], ['split-001-residual', null])
      }),
    ))

  test('deletes a split only after the user confirms', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ScreenWorkspaceNoDeps, props)
        s.loaded('workspace', workspace)
        s.send(M.ClickedDeleteSplit({ nodeId: 'root' })).expectExact(ConfirmDeleteSplit)
        s.resolve(ConfirmDeleteSplit, M.CancelledDeleteSplit())
        assert.strictEqual(s.model.pending, false)
        s.send(M.ClickedDeleteSplit({ nodeId: 'root' })).expectExact(ConfirmDeleteSplit)
        s.resolve(ConfirmDeleteSplit, M.ConfirmedDeleteSplit({ nodeId: 'root' })).expectExact(DeleteSplit)
        s.resolve(DeleteSplit, M.SucceededDeleteSplit({ nodeId: 'root' }))
        s.loaded('workspace', workspace)
        assert.deepStrictEqual([s.model.selectedNodeId, s.model.pending], ['root', false])
      }),
    ))

  test('marks a node final, shows a failure, and opens and closes an image', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ScreenWorkspaceNoDeps, props)
        s.loaded('workspace', workspace)
        s.send(M.ClickedSetFinal({ nodeId: 'root', final: true })).expectExact(FinalizeNode)
        s.resolve(FinalizeNode, M.FailedWorkspaceAction({ message: 'Node update failed.' }))
        s.loaded('workspace', workspace)
        assert.deepStrictEqual([s.model.pending, s.model.error], [false, 'Node update failed.'])
        s.send(M.ClickedNodeImage({ image: { src: '/img', label: 'Source screen', detail: 'source node · depth 0' } }))
        assert.strictEqual(s.model.viewer?.label, 'Source screen')
        s.send(M.PressedEscape())
        assert.strictEqual(s.model.viewer, null)
      }),
    ))
})
