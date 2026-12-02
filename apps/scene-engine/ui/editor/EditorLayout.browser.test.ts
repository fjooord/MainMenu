/** The Mount of EditorLayout that only a browser runs: while the scene has unsaved changes, a link click and a page unload ask first. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Page } from 'playwright'
import { withApp } from '../testing/browser-harness'
import { demoApi } from '../testing/demo-api'

/** Moves the headline one percent with an arrow key, so the scene has unsaved changes. */
const editScene = async (page: Page) => {
  const headline = page.locator('section[style*="grid-area: canvas"] [data-layer-id="headline"]')
  await headline.getByText('DEMO TITLE').waitFor()
  await headline.click()
  await page.locator('[data-handle="se"]').waitFor()
  await page.keyboard.press('ArrowRight')
  await page.getByText('Unsaved changes').waitFor()
}

test('GuardUnsavedChanges: a saved scene lets a link go at once', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    await page.getByText('Saved', { exact: true }).waitFor()
    const dialogs: Array<string> = []
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.message())
      void dialog.dismiss()
    })
    await page.getByRole('link', { name: 'Demo' }).click()
    await page.waitForURL('**/projects/demo')
    assert.deepStrictEqual(dialogs, [])
  }))

test('GuardUnsavedChanges: with unsaved changes, a link click is held and asks to save, then to leave', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    await editScene(page)
    const dialogs: Array<string> = []
    const asked = new Promise<void>((resolve) =>
      page.on('dialog', (dialog) => {
        dialogs.push(dialog.message())
        void dialog.dismiss()
        if (dialogs.length === 2) resolve()
      }),
    )
    await page.getByRole('link', { name: 'Demo' }).click()
    await asked
    assert.deepStrictEqual(dialogs, ['Save scene changes before leaving?', 'Leave without saving?'])
    assert.strictEqual(new URL(page.url()).pathname, '/editor')
    await page.getByText('Unsaved changes').waitFor()
  }))

/** True when the page's beforeunload listeners ask the browser's leave prompt, as they do by cancelling the event. */
const asksBeforeUnload = (page: Page) =>
  page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  })

test('GuardUnsavedChanges: closing the page asks the leave prompt only while the scene has unsaved changes', { timeout: 30_000 }, () =>
  withApp('/editor?project=demo&scene=title', demoApi, async ({ page }) => {
    await page.getByText('Saved', { exact: true }).waitFor()
    assert.strictEqual(await asksBeforeUnload(page), false)
    await editScene(page)
    assert.strictEqual(await asksBeforeUnload(page), true)
  }))
