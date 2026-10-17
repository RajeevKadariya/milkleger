import { expect, test, type Page } from '@playwright/test'

/**
 * Production batches — end-to-end against the live API.
 *
 * The write test creates a **draft** batch (no stock movement) and then
 * **reverses** it, so the demo data is left as a reversed record rather than
 * being deleted — the same convention the manual probes used.
 */

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

async function gotoProduction(page: Page) {
  await page.getByRole('link', { name: 'Production' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Production' })).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await login(page)
  await gotoProduction(page)
})

test('lists batches and renders the filter toolbar', async ({ page }) => {
  await expect(page.locator('tbody').getByText(/BATCH-\d/).first()).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Status' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Output product' })).toBeVisible()
  await expect(page.getByPlaceholder(/Search batch code/)).toBeVisible()
})

test('search narrows to a single batch, then shows the empty state', async ({ page }) => {
  const search = page.getByPlaceholder(/Search batch code/)
  const code = (await page.locator('tbody tr').first().locator('td').first().innerText()).trim()

  await search.fill(code)
  await expect(page.locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('tbody').getByText(code)).toBeVisible()

  await search.fill('ZZZ-NOPE')
  await expect(page.getByText('No production batches in this range')).toBeVisible()
})

test('opens the slide-over detail for a batch', async ({ page }) => {
  await page.locator('tbody tr').first().click()
  const sheet = page.getByRole('dialog')
  await expect(sheet.getByRole('heading', { name: /BATCH-\d/ })).toBeVisible()
  await expect(sheet.getByText('Inputs consumed')).toBeVisible()
  await expect(sheet.getByText('Total cost')).toBeVisible()
  await expect(sheet.getByText('Output unit cost')).toBeVisible()
})

test('the create form validates client-side without writing', async ({ page }) => {
  await page.getByRole('button', { name: 'New batch' }).first().click()
  await expect(page.getByRole('heading', { name: 'New production batch' })).toBeVisible()

  await page.getByRole('button', { name: 'Create & complete' }).click()
  await expect(page.getByText('Select the product being produced.')).toBeVisible()
  await expect(page.getByText('Enter an output quantity greater than zero.')).toBeVisible()
  await expect(page.getByText('Add at least one input with a quantity.')).toBeVisible()

  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('heading', { name: 'New production batch' })).toBeHidden()
})

test('creates a draft batch and reverses it (write path)', async ({ page }) => {
  await page.getByRole('button', { name: 'New batch' }).first().click()
  const form = page.getByRole('dialog')
  await expect(form.getByRole('heading', { name: 'New production batch' })).toBeVisible()

  // Output product + quantity. Demo product names are editable in the
  // workspace, so take whatever finished good the picker offers first rather
  // than hard-coding a seeded name.
  await form.getByRole('combobox').nth(0).click()
  await page.getByRole('option').first().click()
  await form.getByLabel('Output quantity').fill('1')

  // One input (raw material) + quantity.
  await form.getByRole('combobox').nth(1).click()
  await page.getByRole('option', { name: /Raw Milk/ }).click()
  await form.getByLabel('Input quantity').first().fill('2')

  await form.getByRole('button', { name: 'Save as draft' }).click()
  await expect(page.getByText('Draft batch saved')).toBeVisible()

  // A draft row is now present.
  const draftRow = page
    .locator('tbody tr', { has: page.getByText('draft', { exact: true }) })
    .first()
  await expect(draftRow).toBeVisible()
  const code = (await draftRow.locator('td').first().innerText()).trim()
  expect(code).toMatch(/^BATCH-/)

  // Reverse it (cleanup — leaves a reversed record, not a deletion).
  await page.getByRole('button', { name: `Reverse batch ${code}` }).click()
  const confirm = page.getByRole('dialog')
  await confirm.getByLabel('Reason').fill('E2E cleanup')
  await confirm.getByRole('button', { name: 'Reverse batch' }).click()

  await expect(page.getByText('Batch reversed')).toBeVisible()
  await expect(page.locator('tbody tr', { hasText: code })).toContainText('reversed')
})
