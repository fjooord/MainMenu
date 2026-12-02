/** The Mount of LayerForm that only a browser runs: it reads the asset's aspect ratio, so a size on auto follows it. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCloseTo, withApp } from '../../testing/browser-harness'
import { demoApi } from '../../testing/demo-api'
import { fieldRow, pickLayer } from '../../testing/editor-page'

test('ResolveAspectRatio: turning off the auto height sizes the layer from its 2:1 image', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page, requests }) => {
    await pickLayer(page, 'Badge [image]')
    const height = fieldRow(page, 'Height %')
    // The mount fetches the SVG and reads its viewBox.
    await page.waitForFunction(() => performance.getEntriesByType('resource').some((entry) => entry.name.endsWith('/badge.svg')))
    assert.ok(requests.includes('GET /api/projects/demo/assets/image/badge.svg'))
    await height.getByRole('checkbox').uncheck()
    // A width of 30% of a 1440 stage is 432px; half of that is 216px, 20% of a 1080 stage.
    await page.waitForFunction(() => {
      const row = [...document.querySelectorAll('section[style*="inspector"] label')].find((label) => label.textContent === 'Height %')?.parentElement
      const input = row?.querySelector<HTMLInputElement>('input:not([type="range"]):not([type="checkbox"])')
      return input?.value === '20'
    })
    const badge = (await page.locator('section[style*="grid-area: canvas"] [data-layer-id="badge"]').boundingBox())!
    assertCloseTo(badge.width / badge.height, 2, 1)
  }))
