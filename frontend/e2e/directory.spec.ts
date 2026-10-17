import { expect, test, type Page } from '@playwright/test'

/**
 * Directory — end-to-end against the live API.
 *
 * Write paths create clearly-labelled "ZZ-QA" records and deactivate them at the
 * end (the API only soft-deletes). A QA customer is created with an opening
 * balance so the payment flow can be verified without touching seeded data.
 */

const API = 'http://127.0.0.1:8010/api/v1'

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

/** Filter the table by an exact-ish name and open its detail slide-over. */
async function openRow(page: Page, name: string) {
  await page.getByLabel('Search').fill(name)
  const row = page.locator('tbody tr', { hasText: name }).first()
  await expect(row).toBeVisible()
  await row.click()
  return page.getByRole('dialog')
}

test.describe('Products', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await goto(page, 'Products')
  })

  test('renders valuation KPIs and the catalogue table', async ({ page }) => {
    await expect(page.getByText('Stock value', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('Products', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('Low stock', { exact: true }).first()).toBeVisible()
    await expect(page.locator('tbody tr').first()).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Category' })).toBeVisible()
    await expect(page.getByLabel('Low stock only')).toBeVisible()
    await expect(page.getByLabel('Sellable only')).toBeVisible()
  })

  test('validates the create form before writing', async ({ page }) => {
    await page.getByRole('button', { name: 'New product' }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'New product' })).toBeVisible()

    await dialog.getByRole('button', { name: 'Create product' }).click()
    await expect(dialog.getByText(/Enter a name/)).toBeVisible()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })

  test('creates a product, opens it, then deactivates it (write path)', async ({ page }) => {
    const name = `ZZ-QA Product ${Date.now()}`

    await page.getByRole('button', { name: 'New product' }).first().click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Name').fill(name)
    await form.getByLabel('Sell price').fill('25.00')
    await form.getByRole('button', { name: 'Create product' }).click()
    await expect(page.getByText('Product created')).toBeVisible()

    const sheet = await openRow(page, name)
    await expect(sheet.getByRole('heading', { name })).toBeVisible()
    await expect(sheet.getByText('Recent movements')).toBeVisible()

    await sheet.getByRole('button', { name: 'Deactivate' }).click()
    const confirm = page.getByRole('dialog').filter({ hasText: 'Deactivate this product?' })
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Deactivate' }).click()
    await expect(page.getByText('Product deactivated')).toBeVisible()

    const row = page.locator('tbody tr', { hasText: name }).first()
    await expect(row.getByText('Inactive')).toBeVisible()
  })
})

test.describe('Customers', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await goto(page, 'Customers')
  })

  test('opens the detail panel with balance and ledger tabs', async ({ page }) => {
    const row = page.locator('tbody tr').first()
    const name = (await row.locator('td').first().innerText()).split('\n')[0]!.trim()
    await row.click()

    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name })).toBeVisible()
    await expect(sheet.getByText('Balance due')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Record payment' })).toBeVisible()

    await sheet.getByRole('tab', { name: 'Statement' }).click()
    await expect(sheet.getByText('Closing balance')).toBeVisible()

    await sheet.getByRole('tab', { name: 'Receipts' }).click()
    await expect(sheet.getByRole('columnheader', { name: 'Receipt' })).toBeVisible()
  })

  test('records payments and refuses deactivation until settled (write path)', async ({
    page,
  }) => {
    const name = `ZZ-QA Customer ${Date.now()}`

    await page.getByRole('button', { name: 'New customer' }).first().click()
    const form = page.getByRole('dialog')
    await form.getByLabel('Name').fill(name)
    await form.getByLabel('Opening balance').fill('100')
    await form.getByRole('button', { name: 'Create customer' }).click()
    await expect(page.getByText('Customer created')).toBeVisible()

    const sheet = await openRow(page, name)
    const balanceDue = sheet.getByText('Balance due').locator('..')
    await expect(balanceDue).toContainText('100.00')

    // Partial payment updates the outstanding balance.
    await sheet.getByRole('button', { name: 'Record payment' }).click()
    await sheet.getByLabel('Amount').fill('40')
    await sheet.getByRole('button', { name: 'Record payment' }).click()
    await expect(page.getByText('Payment recorded').first()).toBeVisible()
    await expect.poll(async () => balanceDue.innerText()).toContain('60.00')

    // The server refuses to deactivate a customer who still owes money.
    await sheet.getByRole('button', { name: 'Deactivate' }).click()
    const confirm = page.getByRole('dialog').filter({ hasText: 'Deactivate this customer?' })
    await confirm.getByRole('button', { name: 'Deactivate' }).click()
    await expect(page.getByText(/still owes/).first()).toBeVisible()
    await confirm.getByRole('button', { name: 'Cancel' }).click()

    // Settle the balance, then deactivation succeeds.
    await sheet.getByRole('button', { name: 'Record payment' }).click()
    await sheet.getByLabel('Amount').fill('60')
    await sheet.getByRole('button', { name: 'Record payment' }).click()
    await expect.poll(async () => balanceDue.innerText()).toContain('0.00')

    await sheet.getByRole('button', { name: 'Deactivate' }).click()
    const confirm2 = page.getByRole('dialog').filter({ hasText: 'Deactivate this customer?' })
    await confirm2.getByRole('button', { name: 'Deactivate' }).click()
    await expect(page.getByText('Customer deactivated')).toBeVisible()
  })

  test('a focus link opens the matching customer panel', async ({ page, request }) => {
    const tokenRes = await request.post(`${API}/auth/login`, {
      data: { email: 'admin@milkleger.app', password: 'Admin@12345' },
    })
    const { access_token } = (await tokenRes.json()) as { access_token: string }
    const listRes = await request.get(`${API}/customers?page_size=1`, {
      headers: { Authorization: `Bearer ${access_token}` },
    })
    const list = (await listRes.json()) as { items: Array<{ id: number; name: string }> }
    const target = list.items[0]!

    await page.goto(`/customers?focus=${target.id}`)
    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name: target.name })).toBeVisible()
    await expect(page).not.toHaveURL(/focus=/)
  })
})

test.describe('Farmers', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await goto(page, 'Farmers')
  })

  test('opens the detail panel and its collections tab', async ({ page }) => {
    const row = page.locator('tbody tr').first()
    const name = (await row.locator('td').first().innerText()).split('\n')[0]!.trim()
    await row.click()

    const sheet = page.getByRole('dialog')
    await expect(sheet.getByRole('heading', { name })).toBeVisible()
    await expect(sheet.getByText('Payable')).toBeVisible()

    await sheet.getByRole('tab', { name: 'Collections' }).click()
    await expect(sheet.getByRole('columnheader', { name: 'Qty (L)' })).toBeVisible()

    await sheet.getByRole('tab', { name: 'Statement' }).click()
    await expect(sheet.getByText('Closing balance')).toBeVisible()
  })

  test('the pay-farmer form rejects amounts above the payable balance', async ({ page }) => {
    const row = page.locator('tbody tr').first()
    await row.click()
    const sheet = page.getByRole('dialog')

    await sheet.getByRole('button', { name: 'Pay farmer' }).click()
    await sheet.getByLabel('Amount').fill('99999999')
    await sheet.getByRole('button', { name: 'Record payment' }).click()
    await expect(sheet.getByText(/Exceeds the payable balance/)).toBeVisible()
  })
})
