/** The Mount of OverflowText that only a browser runs: it measures the text and adds the full-text tooltip only while the text overflows. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { withApp } from '../../../testing/browser-harness'
import { demoApi } from '../../../testing/demo-api'
import { fieldRow, pickLayer } from '../../../testing/editor-page'

const LONG_ID = 'title-screen-background-artwork-final-version-two'

test('ShowOverflowTip: a value that overflows its box gets a tooltip with its full text, and a label that fits gets none', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    // Backdrop's asset is not in the registry, so the inspector shows its id as text.
    await pickLayer(page, 'Backdrop [image]')
    const asset = fieldRow(page, 'Asset')
    const value = asset.locator('span.truncate', { hasText: LONG_ID })
    await value.waitFor()
    assert.strictEqual(await value.evaluate((node) => node.scrollWidth > node.clientWidth), true)
    const tip = asset.locator('span.pointer-events-none')
    await tip.waitFor({ state: 'attached' })
    assert.strictEqual(await tip.textContent(), LONG_ID)
    assert.strictEqual(await tip.isVisible(), false)
    await value.hover()
    await tip.waitFor({ state: 'visible' })

    // The label "Asset" fits in its 80px box.
    assert.strictEqual(await asset.locator('label span.pointer-events-none').count(), 0)
  }))
