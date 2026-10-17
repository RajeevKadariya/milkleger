import { expect, test, type Page } from '@playwright/test'

/**
 * Milk collections — end-to-end against the live API.
 *
 * The write test records a delivery and then **reverses** it, so the farmer's
 * payable ends where it started and only an immutable compensating entry
 * remains (the same convention the Production/Inventory suites use).
 *
 * Identity is taken from the `POST` response and the uniquely-valued quantity,
 * so the spec can never touch a row written by someone else in this shared
 * workspace.
 */

/** Not a round number, so the row it produces is unambiguous on screen. */
const PROBE_QTY = '7.777'

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
}

async function gotoCollections(page: Page) {
  await page.getByRole('link', { name: 'Collections' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Milk collections' })).toBeVisible()
}

test.describe('Milk collections', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await gotoCollections(page)
  })

  test('renders the payable summary, the table and the filter toolbar', async ({ page }) => {
    await expect(page.getByText('Total liters', { exact: true })).toBeVisible()
    await expect(page.getByText('Total payable', { exact: true })).toBeVisible()
    await expect(page.getByText('Entries', { exact: true })).toBeVisible()

    await expect(page.locator('tbody tr').first()).toBeVisible()
    await expect(page.getByLabel('From date')).toBeVisible()
    await expect(page.getByLabel('To date')).toBeVisible()
    await expect(page.getByLabel('Shift')).toBeVisible()
    await expect(page.getByText('Show reversed')).toBeVisible()
    await expect(page.getByPlaceholder(/Search farmers/)).toBeVisible()
  })

  test('filters by shift against the API', async ({ page }) => {
    await page.getByLabel('Shift').click()
    await page.getByRole('option', { name: 'Evening' }).click()

    // Every visible row must be an evening delivery — asserted with retrying
    // matchers so a stale page can never satisfy them.
    const shiftCell = page.locator('tbody tr td:nth-child(3)')
    await expect(shiftCell.filter({ hasText: 'evening' }).first()).toBeVisible()
    await expect(shiftCell.filter({ hasNotText: 'evening' })).toHaveCount(0)

    await page.getByLabel('Shift').click()
    await page.getByRole('option', { name: 'All shifts' }).click()
    await expect(page.getByLabel('Shift')).toHaveText('All shifts')
  })

  test('search finds a farmer and an unknown term shows the empty state', async ({ page }) => {
    const search = page.getByPlaceholder(/Search farmers/)

    await search.fill('ZZZ-NOPE')
    await expect(page.getByText('No collections in this range')).toBeVisible()

    await search.fill('')
    await expect(page.locator('tbody tr').first()).toBeVisible()
  })

  test('the new-collection form validates without writing', async ({ page }) => {
    await page.getByRole('button', { name: 'New collection' }).first().click()
    const form = page.getByRole('dialog')
    await expect(form.getByRole('heading', { name: 'New milk collection' })).toBeVisible()

    await form.getByRole('button', { name: 'Save collection' }).click()

    // The quantity error is inline; the farmer prompt is the standing hint.
    await expect(form.getByText('Enter a quantity greater than zero.')).toBeVisible()
    await expect(form.getByText(/Pick a supplier/)).toBeVisible()

    // Still open — nothing was submitted.
    await expect(form.getByRole('heading', { name: 'New milk collection' })).toBeVisible()

    await form.getByRole('button', { name: 'Cancel' }).click()
    await expect(form).toBeHidden()
  })

  test('records a collection and reverses it (write path)', async ({ page }) => {
    await page.getByRole('button', { name: 'New collection' }).first().click()
    const form = page.getByRole('dialog')
    await expect(form.getByRole('heading', { name: 'New milk collection' })).toBeVisible()

    const [response] = await Promise.all([
      page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === '/api/v1/milk-collections' &&
          r.request().method() === 'POST',
      ),
      (async () => {
        await form.getByRole('combobox', { name: 'Farmer' }).click()
        await page.getByRole('option').first().click()
        await form.getByLabel(/Quantity \(liters\)/).fill(PROBE_QTY)
        await form.getByRole('button', { name: 'Save collection' }).click()
      })(),
    ])

    expect(response.status()).toBe(201)
    const created = (await response.json()) as { farmer_name: string; quantity_liters: string }
    expect(created.quantity_liters).toBe(PROBE_QTY)

    await expect(page.getByText('Milk collection recorded')).toBeVisible()

    // Narrow the list to this farmer, then pick the row out by its unique quantity.
    await page.getByPlaceholder(/Search farmers/).fill(created.farmer_name)
    const row = page.locator('tbody tr', { hasText: PROBE_QTY }).first()
    await expect(row).toBeVisible()
    await expect(row).toContainText('Posted')

    // Reverse it — posts a compensating entry and keeps the original.
    await row.getByRole('button', { name: /^Reverse collection for/ }).click()
    const confirm = page.getByRole('dialog').filter({ hasText: 'Reverse this collection?' })
    await expect(confirm).toBeVisible()
    await confirm.getByLabel('Reason').fill('E2E cleanup')
    await confirm.getByRole('button', { name: 'Reverse collection' }).click()

    await expect(page.getByText('Collection reversed')).toBeVisible()

    // The list endpoint excludes reversals by default, so the row leaves the
    // table — which is exactly why the table's Reversed badge needs the opt-in.
    await expect(page.locator('tbody tr', { hasText: PROBE_QTY })).toHaveCount(0)

    await page.getByLabel('Show reversed').check()
    const reversedRow = page.locator('tbody tr', { hasText: PROBE_QTY }).first()
    await expect(reversedRow).toBeVisible()
    await expect(reversedRow).toContainText('Reversed')
  })
})
