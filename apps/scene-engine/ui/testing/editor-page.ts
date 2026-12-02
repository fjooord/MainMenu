/** Locators for the editor page in the browser checks. */
import type { Locator, Page } from 'playwright'

export const inspector = (page: Page) => page.locator('section[style*="inspector"]')

/** The inspector row whose label is `label`: the label on the left, its control on the right. */
export const fieldRow = (page: Page, label: string): Locator =>
  inspector(page).locator('label', { has: page.getByText(label, { exact: true }) }).locator('xpath=..')

/** Picks a layer by its row in the hierarchy, such as `Badge [image]`, and waits for the inspector to show it. */
export const pickLayer = async (page: Page, row: string) => {
  await page.getByText(row, { exact: true }).click()
  const name = row.replace(/ \[.*$/, '')
  await page.waitForFunction(
    (expected) => document.querySelector<HTMLInputElement>('section[style*="inspector"] input[aria-label="Object name"]')?.value === expected,
    name,
  )
}
