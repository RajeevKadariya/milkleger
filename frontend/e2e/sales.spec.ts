import { expect, test, type Page } from '@playwright/test'

/**
 * Sales — end-to-end against the live API.
 *
 * The write test creates a cash invoice and then **reverses** it, so stock is
 * returned and a compensating ledger entry is posted (the original invoice is
 * kept, per the API's no-hard-delete rule). The invoice identity comes from the
 * `POST` response rather than from "the newest row", so a concurrent writer in
 * this shared workspace cannot be mistaken for this test's data.
 */

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
}

async function gotoSales(page: Page) {
  await page.getByRole('link', { name: 'Sales' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Sales' })).toBeVisible()
}

/**
 * A sellable product that actually has stock on hand.
 *
 * The seeded catalogue contains sellable finished goods with **zero** stock, so
 * "the first option" would fail with a 422 on save. Product names and SKUs are
 * editable in this workspace, so the product is resolved from the API instead of
 * being hard-coded.
 */
async function stockedProduct(page: Page) {
  const auth = await page.request.post('/api/v1/auth/login', {
    data: { email: 'admin@milkleger.app', password: 'Admin@12345' },
  })
  const { access_token } = (await auth.json()) as { access_token: string }

  const inventory = await page.request.get('/api/v1/inventory?page_size=200', {
    headers: { Authorization: `Bearer ${access_token}` },
  })
  const { items } = (await inventory.json()) as {
    items: { name: string; sku: string; quantity_on_hand: string }[]
  }

  const stocked = items.find((item) => Number(item.quantity_on_hand) > 1)
  expect(stocked, 'the workspace should hold at least one product in stock').toBeTruthy()
  return stocked!
}

test.describe('Sales', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await gotoSales(page)
  })

  test('renders the invoice table and the filter toolbar', async ({ page }) => {
    await expect(page.locator('tbody').getByText(/INV-/).first()).toBeVisible()

    await expect(page.getByLabel('From date')).toBeVisible()
    await expect(page.getByLabel('To date')).toBeVisible()
    await expect(page.getByLabel('Sale type')).toBeVisible()
    await expect(page.getByLabel('Status')).toBeVisible()
    await expect(page.getByText('Unpaid only')).toBeVisible()
    await expect(page.getByPlaceholder(/Search invoice or customer/)).toBeVisible()
  })

  test('opens the invoice slide-over with its line items and totals', async ({ page }) => {
    const row = page.locator('tbody tr').first()
    const invoice = (await row.locator('td').first().innerText()).trim()
    await row.locator('td').first().click()

    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name: `Invoice ${invoice}` })).toBeVisible()
    await expect(sheet.getByRole('heading', { name: 'Line items' })).toBeVisible()

    // The line-item header row…
    for (const column of ['Product', 'Qty', 'Price', 'Total']) {
      await expect(sheet.getByRole('columnheader', { name: column })).toBeVisible()
    }
    // …and the invoice's own summary terms.
    for (const term of ['Sale type', 'Status', 'Gross profit', 'Cost of goods', 'Balance due']) {
      await expect(sheet.getByRole('term').filter({ hasText: term })).toBeVisible()
    }

    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })

  test('filters by status and by unpaid-only against the API', async ({ page }) => {
    // Posted — certainly present in the demo window.
    await page.getByLabel('Status').click()
    await page.getByRole('option', { name: 'Posted' }).click()

    const statusCell = page.locator('tbody tr td:nth-child(6)')
    await expect(statusCell.filter({ hasText: 'posted' }).first()).toBeVisible()
    await expect(statusCell.filter({ hasNotText: 'posted' })).toHaveCount(0)

    // Reversed — the complement must never leak through. (Tolerates a window
    // with no reversals, since the assertion is about the filtered set.)
    await page.getByLabel('Status').click()
    await page.getByRole('option', { name: 'Reversed' }).click()
    await expect(statusCell.filter({ hasNotText: 'reversed' })).toHaveCount(0)

    await page.getByLabel('Status').click()
    await page.getByRole('option', { name: 'All statuses' }).click()
    await expect(page.getByLabel('Status')).toHaveText('All statuses')

    // Unpaid only implies posted, by definition of the API's filter.
    await page.getByLabel('Unpaid only').check()
    await expect(page.getByLabel('Unpaid only')).toBeChecked()
    await expect(statusCell.filter({ hasNotText: 'posted' })).toHaveCount(0)
    await page.getByLabel('Unpaid only').uncheck()
    await expect(page.getByLabel('Unpaid only')).not.toBeChecked()
  })

  test('the invoice form validates client-side without writing', async ({ page }) => {
    await page.getByRole('button', { name: 'New invoice' }).first().click()
    const form = page.getByRole('dialog')
    await expect(form.getByRole('heading', { name: 'New sale invoice' })).toBeVisible()

    // Defaults are ready to use: cash, today, one line.
    await expect(form.getByRole('radio', { name: 'Cash' })).toHaveAttribute('aria-checked', 'true')
    const today = (() => {
      const now = new Date()
      return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
    })()
    await expect(form.getByLabel(/Invoice date/)).toHaveValue(today)

    await form.getByRole('button', { name: 'Create invoice' }).click()
    await expect(form.getByText('Select a customer.')).toBeVisible()
    await expect(form.getByText('Add at least one product with a quantity.')).toBeVisible()

    // Still open — nothing was submitted.
    await expect(form.getByRole('heading', { name: 'New sale invoice' })).toBeVisible()

    await form.getByRole('button', { name: 'Cancel' }).click()
    await expect(form).toBeHidden()
  })

  test('creates a cash invoice and reverses it (write path)', async ({ page }) => {
    const note = `ZZ-QA Sale ${Date.now()}`
    const product = await stockedProduct(page)

    await page.getByRole('button', { name: 'New invoice' }).first().click()
    const form = page.getByRole('dialog')
    await expect(form.getByRole('heading', { name: 'New sale invoice' })).toBeVisible()

    const [response] = await Promise.all([
      page.waitForResponse(
        (r) => new URL(r.url()).pathname === '/api/v1/sales' && r.request().method() === 'POST',
      ),
      (async () => {
        await form.getByRole('combobox', { name: 'Customer' }).click()
        await page.getByRole('option').first().click()

        // The line-item product picker has no label; reach it by its placeholder
        // and filter by the SKU the API gave us, which is unique.
        await form.getByRole('combobox').filter({ hasText: 'Select a product' }).click()
        await page.getByPlaceholder(/Search products/).fill(product.sku)
        await page.getByRole('option').first().click()
        await form.getByLabel('Quantity').fill('1')
        await form.getByLabel('Notes').fill(note)

        await form.getByRole('button', { name: 'Create invoice' }).click()
      })(),
    ])

    expect(response.status()).toBe(201)
    const created = (await response.json()) as { invoice_number: string; total: string }
    expect(created.invoice_number).toMatch(/^INV-/)
    expect(Number(created.total)).toBeGreaterThan(0)

    await expect(page.getByText('Sale recorded')).toBeVisible()
    await expect(form).toBeHidden()

    // Find it by invoice number (the API searches it), then confirm identity in
    // the slide-over before touching anything.
    await page.getByLabel('Search').fill(created.invoice_number)
    const row = page.locator('tbody tr', { hasText: created.invoice_number }).first()
    await expect(row).toBeVisible()

    await row.locator('td').first().click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name: `Invoice ${created.invoice_number}` })).toBeVisible()
    await expect(sheet.getByText(note)).toBeVisible()
    await expect(sheet.getByText(product.name)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()

    // Reverse it — stock returns and a compensating entry is posted.
    await page.getByRole('button', { name: `Reverse invoice ${created.invoice_number}` }).click()
    const confirm = page.getByRole('dialog').filter({ hasText: 'Reverse this invoice?' })
    await expect(confirm).toBeVisible()
    await confirm.getByLabel('Reason').fill('E2E cleanup')
    await confirm.getByRole('button', { name: 'Reverse invoice' }).click()

    await expect(page.getByText('Invoice reversed')).toBeVisible()
    await expect(row).toContainText('reversed')
  })
})
