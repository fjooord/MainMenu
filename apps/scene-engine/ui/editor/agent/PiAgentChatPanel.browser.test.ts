/** The Mount of PiAgentChatPanel that only a browser runs: the message list stays scrolled to its end. */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Page } from 'playwright'
import { withApp } from '../../testing/browser-harness'
import { demoApi } from '../../testing/demo-api'

/**
 * A desktop bridge whose agent answers each message with 30 more, and which
 * the test can make publish a state, as the Electron preload does.
 */
const fakeBridge = (page: Page) =>
  page.addInitScript(() => {
    const listeners: Array<(event: unknown) => void> = []
    const state = (count: number) => ({
      status: 'idle',
      messages: Array.from({ length: count }, (_, i) => ({ id: `m${i}`, role: i % 2 === 0 ? 'user' : 'assistant', text: `Message ${i}`, timestamp: i })),
      modelId: 'gpt-5.5',
      thinkingLevel: 'medium',
      cwd: null,
      sessionId: null,
      sessionFile: null,
      activeTool: null,
      error: null,
    })
    let count = 0
    const publish = (next: number) => {
      count = next
      for (const listener of listeners) listener({ type: 'state', state: state(count) })
    }
    Object.assign(window, {
      publishAgentMessages: publish,
      mainMenu: {
        app: { getInfo: async () => ({}), onCommand: () => () => undefined },
        agent: {
          getState: async () => state(count),
          sendMessage: async () => state((count += 30)),
          abort: async () => state(count),
          reset: async () => state((count = 0)),
          onEvent: (listener: (event: unknown) => void) => {
            listeners.push(listener)
            return () => listeners.splice(listeners.indexOf(listener), 1)
          },
        },
      },
    })
  })

/** How far the message list is from its end, in pixels, and how far it has scrolled. */
const scrollOf = (page: Page) =>
  page
    .locator('aside', { hasText: 'Scene Agent' })
    .locator('.overflow-auto')
    .evaluate((list) => ({ fromEnd: list.scrollHeight - list.clientHeight - list.scrollTop, top: list.scrollTop }))

test('ScrollToEnd: a reply and a published state each scroll the message list to its end', { timeout: 30_000 }, () =>
  withApp(
    '/editor?project=demo&scene=title',
    demoApi,
    async ({ page }) => {
      const panel = page.locator('aside', { hasText: 'Scene Agent' })
      await panel.getByText('No messages').waitFor()
      await panel.locator('textarea').fill('Make the title bigger')
      await panel.getByRole('button', { name: 'Send' }).click()
      await panel.getByText('Message 29').waitFor()
      const afterReply = await scrollOf(page)
      assert.ok(afterReply.top > 0)
      assert.ok(afterReply.fromEnd <= 1)

      await page.evaluate(() => Reflect.get(window, 'publishAgentMessages')(60))
      await panel.getByText('Message 59').waitFor()
      const afterPublish = await scrollOf(page)
      assert.ok(afterPublish.top > afterReply.top)
      assert.ok(afterPublish.fromEnd <= 1)
    },
    { before: fakeBridge },
  ))
