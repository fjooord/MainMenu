/** The Mount of PropertyFields that only a browser runs: it places a property's description under its name, and closes it on Escape or a press outside. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertCloseTo, withApp } from '../../testing/browser-harness'
import { demoApi } from '../../testing/demo-api'
import { inspector, pickLayer } from '../../testing/editor-page'

test('PlaceDescription: the description opens under its name, stays on a press inside, and closes on Escape or a press outside', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    await pickLayer(page, 'Badge [image]')
    const name = inspector(page).getByRole('button', { name: 'Repeat X' })
    const tooltip = page.getByRole('tooltip')
    await name.click()
    await tooltip.getByText('Tile the media horizontally', { exact: false }).waitFor()
    const anchor = (await name.boundingBox())!
    const placed = (await tooltip.boundingBox())!
    assertCloseTo(placed.y, anchor.y + anchor.height + 4, 0)
    assertCloseTo(placed.x, anchor.x, 0)

    await page.keyboard.press('Escape')
    await tooltip.waitFor({ state: 'detached' })

    await name.click()
    await tooltip.click()
    assert.strictEqual(await tooltip.isVisible(), true)
    await page.getByText('Hierarchy', { exact: true }).click()
    await tooltip.waitFor({ state: 'detached' })
  }))
