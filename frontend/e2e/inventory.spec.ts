import { expect, test, type Page } from '@playwright/test'

/**
 * Inventory — end-to-end against the live API.
 *
 * The write test records a spoilage movement and then a compensating
 * adjustment on the same product, so stock ends exactly where it started.
 * Two ledger entries remain (by design — movements are immutable history).
 */

const PROBE_PRODUCT = 'Raw Milk (procured)'

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

async function gotoInventory(page: Page) {
  await page.getByRole('link', { name: 'Inventory' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Inventory' })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await login(page)
  await gotoInventory(page)
})

test('renders valuation KPIs and the stock table', async ({ page }) => {
  await expect(page.getByText('Stock value', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Products tracked', { exact: true })).toBeVisible()
  await expect(page.getByText('Low stock', { exact: true })).toBeVisible()
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Category' })).toBeVisible()
  await expect(page.getByLabel('Low stock only')).toBeVisible()
})

test('switches to the movement ledger', async ({ page }) => {
  await page.getByRole('tab', { name: 'Movement ledger' }).click()
  await expect(page.locator('tbody tr').first()).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Movement type' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Product' })).toBeVisible()
  await expect(page.getByPlaceholder(/Search product or SKU/)).toBeVisible()
})

test('opens the stock slide-over with recent movements', async ({ page }) => {
  const row = page.locator('tbody tr').first()
  const name = (await row.locator('td').first().innerText()).split('\n')[0]!.trim()
  await row.click()

  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name })).toBeVisible()
  await expect(sheet.getByText('Recent movements')).toBeVisible()
  await expect(sheet.getByText('Stock value', { exact: true })).toBeVisible()
  await expect(sheet.getByRole('button', { name: 'Adjust stock', exact: true })).toBeVisible()
})

test('the adjustment dialog validates before writing', async ({ page }) => {
  await page.getByRole('button', { name: 'Adjust stock', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Adjust stock' })).toBeVisible()

  await dialog.getByRole('button', { name: 'Record adjustment' }).click()
  await expect(dialog.getByText('Select the product to adjust.')).toBeVisible()
  await expect(dialog.getByText('Enter the quantity change.')).toBeVisible()
  await expect(dialog.getByText(/Give a short reason/)).toBeVisible()

  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
})

test('records a spoilage adjustment and compensates it (write path)', async ({ page }) => {
  const row = page.locator('tbody tr', { hasText: PROBE_PRODUCT }).first()
  const onHandCell = row.locator('td').nth(2)
  const before = (await onHandCell.innerText()).replace(/\s+/g, ' ').trim()

  const adjust = async (type: string, delta: string, reason: string, assertToast: boolean) => {
    await page.getByRole('button', { name: 'Adjust stock', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Adjust stock' })).toBeVisible()

    await dialog.getByRole('combobox', { name: 'Product' }).click()
    await page.getByRole('option', { name: PROBE_PRODUCT }).click()
    await dialog.getByRole('combobox', { name: 'Movement type' }).click()
    await page.getByRole('option', { name: type }).click()
    await dialog.getByLabel('Quantity change').fill(delta)
    await dialog.getByLabel('Reason').fill(reason)
    await dialog.getByRole('button', { name: 'Record adjustment' }).click()

    // Success closes the dialog (onDone) and fires a toast.
    await expect(dialog).toBeHidden()
    if (assertToast) await expect(page.getByText('Stock adjusted')).toBeVisible()
  }

  await adjust('Spoilage / loss', '-1', 'E2E inventory probe', true)
  await adjust('Adjustment (count variance)', '1', 'E2E inventory probe undo', false)

  await expect
    .poll(async () => (await onHandCell.innerText()).replace(/\s+/g, ' ').trim())
    .toBe(before)
})
