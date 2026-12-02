/** The Mount of ScenePage that only a browser runs: it draws the scene live, fits it to the window, and reports each scene the runtime opens. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Page } from 'playwright'
import { assertCloseTo, withApp } from '../../testing/browser-harness'
import { demoApi } from '../../testing/demo-api'

const STAGE_W = 1440
const STAGE_H = 1080

/** The stage's scale, as the window's size sets it and as the page drew it. */
const scales = (page: Page) =>
  page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-layer-id]')?.parentElement
    const wrap = stage?.parentElement
    return {
      drawn: Number(stage?.style.transform.match(/scale\(([\d.]+)\)/)?.[1]),
      fitted: wrap ? Math.min(wrap.clientWidth / 1440, wrap.clientHeight / 1080) : Number.NaN,
    }
  })

test('RenderPreview: draws the scene fitted to the window, and fits it again when the window resizes', { timeout: 30_000 }, () =>
  withApp('/scenes/title?project=demo&returnTo=%2F', demoApi, async ({ page }) => {
    await page.getByText('DEMO TITLE').waitFor()
    const first = await scales(page)
    assertCloseTo(first.drawn, Math.min(1280 / STAGE_W, 800 / STAGE_H), 3)
    assertCloseTo(first.drawn, first.fitted, 4)

    await page.setViewportSize({ width: 720, height: 900 })
    await page.waitForFunction((before) => {
      const stage = document.querySelector<HTMLElement>('[data-layer-id]')?.parentElement
      return Number(stage?.style.transform.match(/scale\(([\d.]+)\)/)?.[1]) !== before
    }, first.drawn)
    const resized = await scales(page)
    assertCloseTo(resized.drawn, 720 / STAGE_W, 3)
    assertCloseTo(resized.drawn, resized.fitted, 4)
  }))

test('RenderPreview: a scene link the runtime follows opens that scene in the preview, keeping the project and the way back', { timeout: 30_000 }, () =>
  withApp('/scenes/title?project=demo&returnTo=%2F', demoApi, async ({ page }) => {
    await page.getByText('DEMO TITLE').click()
    await page.getByText('START GAME').waitFor()
    const url = new URL(page.url())
    assert.strictEqual(url.pathname, '/scenes/menu')
    assert.strictEqual(url.searchParams.get('project'), 'demo')
    assert.strictEqual(url.searchParams.get('returnTo'), '/')
  }))
