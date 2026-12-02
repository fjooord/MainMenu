import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Story } from '@effect/ui/testing'
import { Effect } from 'effect'
import { run } from '../testing/editorFixture'
import { AssetSwapDropdownEvents as E, AssetSwapDropdownMessage as M, AssetSwapDropdown } from './AssetSwapDropdown'

describe('AssetSwapDropdown', () => {
  test('picking another asset asks for it; picking the current one asks nothing', () =>
    run(
      Effect.gen(function* () {
        const s = yield* Story.make(AssetSwapDropdown, { assetId: 'badge', assetType: 'image', projectId: 'demo' })
        s.loaded('assets', [])
        s.send(M.PickedOption({ assetId: 'badge' }))
        assert.strictEqual(s.current.emitted.length, 0)
        s.send(M.PickedOption({ assetId: 'logo' })).emitted(E.Picked({ assetId: 'logo' }))
      }),
    ))
})
