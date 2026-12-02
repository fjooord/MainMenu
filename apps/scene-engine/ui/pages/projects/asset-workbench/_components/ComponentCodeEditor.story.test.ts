import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect, type Scope } from 'effect'
import type { AssetCreationRecord } from '@/features/asset-creation/types'
import { ComponentCodeEditorMessage as M, ComponentCodeEditorNoDeps, PublishAsset, SaveAssetSource } from './ComponentCodeEditor'

const run = <A>(story: Effect.Effect<A, never, Scope.Scope>) => Effect.runPromise(Effect.scoped(story))

const record: AssetCreationRecord = {
  id: 'badge-art',
  projectId: 'demo',
  name: 'Badge Art',
  sourceImage: 'source.webp',
  componentHtml: '<div></div>',
  componentCss: '',
  renderImage: null,
  promotedAssetId: null,
  createdAt: '2026-11-30T12:00:00.000Z',
  updatedAt: '2026-11-30T12:00:00.000Z',
}
const props = { initialRecord: record, sourceUrl: '/source', renderUrl: null }

describe('ComponentCodeEditor', () => {
  test('saves the edited HTML and CSS', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ComponentCodeEditorNoDeps, props)
        s.send(M.UpdatedHtml({ value: '<b></b>' })).send(M.UpdatedCss({ value: 'b {}' })).send(M.ClickedSave()).expectExact(SaveAssetSource)
        assert.deepStrictEqual(s.pending.at(-1)?.command.args, { projectId: 'demo', assetId: 'badge-art', componentHtml: '<b></b>', componentCss: 'b {}' })
        s.resolve(SaveAssetSource, M.SucceededSaveAsset({ record: { ...record, componentHtml: '<b></b>' } }))
        assert.deepStrictEqual([s.model.pending, s.model.message, s.model.error], [false, 'Saved.', null])
      }),
    ))

  test('publishes the asset, and shows a refused publish', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(ComponentCodeEditorNoDeps, props)
        s.send(M.ClickedPublish()).expectExact(PublishAsset)
        s.resolve(PublishAsset, M.SucceededPublishAsset({ id: 'badge-art', record: { ...record, promotedAssetId: 'badge-art' } }))
        assert.deepStrictEqual([s.model.message, s.model.record.promotedAssetId], ['Promoted as badge-art.', 'badge-art'])
        s.send(M.ClickedPublish()).expectExact(PublishAsset)
        s.resolve(PublishAsset, M.FailedAssetAction({ message: 'Not found' }))
        assert.deepStrictEqual([s.model.pending, s.model.error], [false, 'Not found'])
      }),
    ))
})
