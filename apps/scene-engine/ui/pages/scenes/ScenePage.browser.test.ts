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

/** The title scene with two layers whose assets answer 404: a glyph group (an HTML 404 page in place of its SVG) and an image. */
const missingAssetsApi = {
  ...demoApi,
  '/api/scenes/title?project=demo': {
    json: {
      id: 'title',
      name: 'Title Screen',
      stage: { width: 1440, height: 1080 },
      objects: [
        { id: 'logo', name: 'Logo', type: 'glyph-group', asset: 'logo-glyph', transform: { x: 10, y: 10, width: 20, height: 20 }, visible: true },
        { id: 'headline', name: 'Headline', type: 'text', transform: { x: 'center', y: 70, width: 'auto', height: 'auto', anchor: 'center' }, properties: { text: 'DEMO TITLE', 'font-size': 96, color: '#ffffff' }, visible: true },
        // The image sits in a group, which names no asset: the warning must name the image's own asset.
        {
          id: 'frame',
          name: 'Frame',
          type: 'group',
          transform: { x: 60, y: 10, width: 20, height: 20 },
          children: [{ id: 'photo', name: 'Photo', type: 'image', asset: 'photo', transform: { x: 0, y: 0, width: 100, height: 100 }, visible: true }],
          visible: true,
        },
      ],
    },
  },
  '/api/projects/demo/registries/assets': {
    json: {
      'logo-glyph': { type: 'glyph', file: '/assets/glyph/generated/logo-6c18a4c770.svg' },
      photo: { type: 'image', file: '/assets/image/photo.png' },
    },
  },
  '/api/projects/demo/assets/glyph/generated/logo-6c18a4c770.svg': { status: 404, contentType: 'text/html', body: '<!DOCTYPE html><html><body><h1>404</h1></body></html>' },
  '/api/projects/demo/assets/image/photo.png': { status: 404, contentType: 'text/plain', body: 'Not found' },
} as const

test('RenderPreview: a layer whose asset answers 404 shows a placeholder, warns AssetLoadFailed once on console.warn, and the rest of the scene renders', { timeout: 30_000 }, () => {
  const logs: Array<{ readonly type: string; readonly text: string }> = []
  return withApp(
    '/scenes/title?project=demo&returnTo=%2F',
    missingAssetsApi,
    async ({ page }) => {
      await page.getByText('DEMO TITLE').waitFor()
      await page.getByRole('img', { name: 'Missing asset: logo-glyph' }).waitFor()
      // A failed image keeps its element (as before); the placeholder over it is visual only.
      await page.getByText('Missing asset: photo').waitFor()
      const layers = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('[data-layer-id]')].map((el) => ({
          id: el.dataset.layerId,
          failed: el.dataset.assetError === 'true',
          shown: el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0,
        })),
      )
      assert.deepStrictEqual(layers, [
        { id: 'logo', failed: true, shown: true },
        { id: 'headline', failed: false, shown: true },
        { id: 'frame', failed: false, shown: true },
        { id: 'photo', failed: true, shown: true },
      ])
      const failures = logs.filter((line) => line.text.includes('AssetLoadFailed'))
      const glyph = failures.filter((line) => line.text.includes('/api/projects/demo/assets/glyph/generated/logo-6c18a4c770.svg'))
      const photo = failures.filter((line) => line.text.includes('/api/projects/demo/assets/image/photo.png'))
      // Each failure reaches the console once, through console.warn, with its asset id, URL and status or reason.
      assert.deepStrictEqual(glyph.map((line) => line.type), ['warning'], failures.map((line) => `${line.type} ${line.text}`).join('\n'))
      assert.deepStrictEqual(photo.map((line) => line.type), ['warning'], failures.map((line) => `${line.type} ${line.text}`).join('\n'))
      assert.match(glyph[0]!.text, /asset=logo-glyph/)
      assert.match(glyph[0]!.text, /status=404/)
      assert.match(photo[0]!.text, /asset=photo/)
      assert.match(photo[0]!.text, /reason=media-load/)
    },
    { before: async (page) => page.on('console', (message) => logs.push({ type: message.type(), text: message.text() })) },
  )
})
