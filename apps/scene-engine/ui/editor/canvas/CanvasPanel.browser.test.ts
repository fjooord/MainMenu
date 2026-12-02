/** The Mount of CanvasPanel that only a browser runs: it draws the scene, fits the stage, measures the selection and turns drags and keys into edits. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Page } from 'playwright'
import { assertCloseTo, withApp } from '../../testing/browser-harness'
import { demoApi } from '../../testing/demo-api'

const STAGE_W = 1440
const STAGE_H = 1080

const canvas = (page: Page) => page.locator('section[style*="grid-area: canvas"]')
const layer = (page: Page, id: string) => canvas(page).locator(`[data-layer-id="${id}"]`)
const box = async (page: Page, selector: string) => {
  const found = await page.locator(selector).boundingBox()
  assert.ok(found, `${selector} has no box`)
  return found
}

test('TrackStage: draws the scene and fits the stage to the panel, again when the window resizes', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    await layer(page, 'headline').getByText('DEMO TITLE').waitFor()
    const fitted = async () => {
      const panel = await canvas(page).evaluate((section) => ({ width: section.clientWidth, height: section.clientHeight }))
      const scale = Math.min(panel.width / STAGE_W, panel.height / STAGE_H)
      const frame = await box(page, '.editor-stage-frame')
      assertCloseTo(frame.width, STAGE_W * scale, 0)
      assertCloseTo(frame.height, STAGE_H * scale, 0)
      return scale
    }
    const first = await fitted()
    const before = (await box(page, '.editor-stage-frame')).width
    await page.setViewportSize({ width: 1600, height: 900 })
    await page.waitForFunction((width) => {
      const frame = document.querySelector('.editor-stage-frame')
      return frame instanceof HTMLElement && Math.abs(frame.getBoundingClientRect().width - width) > 1
    }, before)
    const resized = await fitted()
    assert.ok(Math.abs(resized - first) > 0.001, `the scale stayed ${first}`)
  }))

test('TrackStage: a click selects the layer under it, and the selection box measures that layer', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    const badge = layer(page, 'badge')
    await badge.locator('img').waitFor()
    await badge.click()
    await page.locator('[data-handle="se"]').waitFor()
    const target = (await badge.boundingBox())!
    const selection = await canvas(page).locator('[data-handle="se"]').evaluate((handle) => {
      const rect = handle.parentElement!.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    })
    assertCloseTo(selection.x, target.x, 0)
    assertCloseTo(selection.y, target.y, 0)
    assertCloseTo(selection.width, target.width, 0)
    assertCloseTo(selection.height, target.height, 0)
    // The inspector opens on the picked layer.
    await page.locator('section[style*="inspector"]').getByText('image', { exact: true }).waitFor()
  }))

test('TrackStage: a drag moves the layer with the pointer, and an arrow key nudges it one percent', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    const headline = layer(page, 'headline')
    await headline.getByText('DEMO TITLE').waitFor()
    await headline.click()
    await page.locator('[data-handle="se"]').waitFor()
    const start = (await headline.boundingBox())!
    await page.mouse.move(start.x + 10, start.y + 10)
    await page.mouse.down()
    await page.mouse.move(start.x + 50, start.y + 30, { steps: 5 })
    await page.mouse.up()
    // Each move redraws the scene; the layer settles where the pointer let go.
    await page.waitForFunction((x) => {
      const node = document.querySelector('section[style*="grid-area: canvas"] [data-layer-id="headline"]')
      return node !== null && Math.abs(node.getBoundingClientRect().x - x - 40) < 0.5
    }, start.x)
    const dragged = (await headline.boundingBox())!
    assertCloseTo(dragged.y - start.y, 20, 0)
    await page.getByText('Unsaved changes').waitFor()

    const left = async () => Number((await headline.getAttribute('style'))?.match(/left: ([-\d.]+)%/)?.[1])
    const before = await left()
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction((x) => {
      const style = document.querySelector('section[style*="grid-area: canvas"] [data-layer-id="headline"]')?.getAttribute('style') ?? ''
      return Number(style.match(/left: ([-\d.]+)%/)?.[1]) !== x
    }, before)
    assertCloseTo(await left(), before + 1, 2)
  }))

test('TrackStage: dragging an image layer by several steps moves it by the full distance', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    const badge = layer(page, 'badge')
    await badge.locator('img').waitFor()
    await badge.click()
    await page.locator('[data-handle="se"]').waitFor()
    const start = (await badge.boundingBox())!
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
    await page.mouse.down()
    await page.mouse.move(start.x + start.width / 2 + 60, start.y + start.height / 2 + 30, { steps: 6 })
    await page.mouse.up()
    await page.waitForFunction((x) => {
      const node = document.querySelector('section[style*="grid-area: canvas"] [data-layer-id="badge"]')
      return node !== null && Math.abs(node.getBoundingClientRect().x - x - 60) < 0.5
    }, start.x)
    const dragged = (await badge.boundingBox())!
    assertCloseTo(dragged.y - start.y, 30, 0)
  }))
