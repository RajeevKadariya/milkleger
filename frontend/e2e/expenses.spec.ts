import { expect, test, type Page } from '@playwright/test'

/**
 * Expenses — end-to-end against the live API.
 *
 * The write path records a "ZZ-QA" expense and then reverses it (soft, audited);
 * the API keeps the row, so nothing is hard-deleted.
 */

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

async function goto(page: Page, label: string) {
  await page.getByRole('link', { name: label }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
}

test.describe('Expenses', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await goto(page, 'Expenses')
  })

  test('renders spend KPIs, the table and filters', async ({ page }) => {
    await expect(page.getByText('Spend', { exact: true })).toBeVisible()
    await expect(page.getByText('Entries', { exact: true })).toBeVisible()
    await expect(page.getByText('Top category', { exact: true })).toBeVisible()

    await expect(page.getByLabel('From date')).toBeVisible()
    await expect(page.getByLabel('To date')).toBeVisible()
    await expect(page.getByText('Show reversed')).toBeVisible()
    await expect(page.locator('tbody tr').first()).toBeVisible()
  })

  test('validates the create form before writing', async ({ page }) => {
    await page.getByRole('button', { name: 'Record expense' }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Record expense' })).toBeVisible()

    await dialog.getByRole('button', { name: 'Record expense' }).click()
    await expect(dialog.getByText(/amount greater than zero/i)).toBeVisible()
    await expect(dialog.getByText('Select a category.', { exact: true })).toBeVisible()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })

  test('records an expense, opens it and reverses it (write path)', async ({ page }) => {
    const desc = `ZZ-QA Expense ${Date.now()}`

    await page.getByRole('button', { name: 'Record expense' }).first().click()
    const form = page.getByRole('dialog')

    await form.getByRole('combobox', { name: 'Category' }).click()
    await page.getByRole('option').first().click()
    await form.getByLabel('Amount').fill('123.45')
    await form.getByLabel('Description').fill(desc)
    await form.getByRole('button', { name: 'Record expense' }).click()
    await expect(page.getByText('Expense recorded')).toBeVisible()

    // Open the detail slide-over.
    await page.getByLabel('Search').fill(desc)
    const row = page.locator('tbody tr', { hasText: desc }).first()
    await expect(row).toBeVisible()
    await row.click()

    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name: desc })).toBeVisible()
    await expect(sheet.getByText('₹123.45')).toBeVisible()

    // Reverse it (admin only) — the original entry is kept, marked reversed.
    await sheet.getByRole('button', { name: 'Reverse' }).click()
    const confirm = page.getByRole('dialog').filter({ hasText: 'Reverse this expense?' })
    await expect(confirm).toBeVisible()
    await confirm.getByLabel('Reason').fill('Duplicate entry')
    await confirm.getByRole('button', { name: 'Reverse expense' }).click()
    await expect(page.getByText('Expense reversed')).toBeVisible()
    await expect(sheet.getByText('Reversed').first()).toBeVisible()
  })

  test('the command palette records an expense inline (Ctrl+K quick entry)', async ({ page }) => {
    await page.keyboard.press('Control+k')
    const palette = page.getByRole('dialog')
    await expect(palette.getByText('Quick actions')).toBeVisible()

    await palette.getByRole('option', { name: 'Record expense' }).click()

    // The palette closes and the quick-entry dialog opens in its place.
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Record expense' })).toBeVisible()
    await expect(page.getByLabel('Amount')).toBeVisible()
  })
})
