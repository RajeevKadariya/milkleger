import { expect, test, type Page } from '@playwright/test'

/**
 * Dashboard — end-to-end against the live API.
 *
 * Read-only: it asserts the KPIs come from real data (a snapshot date, invoice
 * counts, a product/low-stock breakdown) rather than placeholders, that the
 * three panels always offer either rows or a deliberate empty state, and that
 * the panel shortcuts actually navigate.
 */

const KPI_LABELS = [
  'Sales today',
  'Gross profit today',
  'Milk collected today',
  'Receivables',
  'Payables',
  'Inventory value',
]

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
}

test.describe('Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('renders all six KPIs from real data, not placeholders', async ({ page }) => {
    for (const label of KPI_LABELS) {
      await expect(page.getByText(label, { exact: true })).toBeVisible()
    }

    // The header prints the as-of date the API returned.
    await expect(page.getByText(/^Snapshot for \w+, \d{2} \w{3} \d{4}\.$/)).toBeVisible()

    // Hints are computed from the payload: invoice count, product/low-stock mix.
    await expect(page.getByText(/\d+ invoices? today/)).toBeVisible()
    await expect(page.getByText(/\d+ products · \d+ low/)).toBeVisible()
    await expect(page.getByText(/Outstanding from customers/)).toBeVisible()
    await expect(page.getByText(/Outstanding to farmers/)).toBeVisible()
  })

  test('each panel shows rows or a deliberate empty state', async ({ page }) => {
    // Scope by the card's own title so an empty panel can never be satisfied
    // by its neighbour's contents.
    const card = (title: string) =>
      page
        .locator('div.rounded-xl')
        .filter({ has: page.getByRole('heading', { name: title, level: 3 }) })

    await expect(card('Low stock')).toBeVisible()
    await expect(card('Top debtors')).toBeVisible()
    await expect(card('Recent sales')).toBeVisible()

    // Never a blank card: either list rows, or the named empty state.
    const lowStock = card('Low stock')
    await expect(
      lowStock.locator('li').first().or(lowStock.getByText('Stock levels are healthy')).first(),
    ).toBeVisible()

    const debtors = card('Top debtors')
    await expect(
      debtors.locator('li').first().or(debtors.getByText('No outstanding balances')).first(),
    ).toBeVisible()

    // Recent sales is a real table with the expected columns…
    const recent = card('Recent sales')
    for (const column of ['Invoice', 'Customer', 'Date', 'Total', 'Balance']) {
      await expect(recent.getByRole('columnheader', { name: column })).toBeVisible()
    }

    // …and it renders rows (or says so explicitly).
    await expect(
      recent.locator('tbody tr').first().or(recent.getByText('No sales yet')).first(),
    ).toBeVisible()
  })

  test('the panel shortcuts navigate to the screens behind them', async ({ page }) => {
    await page.getByRole('link', { name: 'Open sales' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Sales' })).toBeVisible()

    await page.getByRole('link', { name: 'Dashboard' }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

    await page.getByRole('link', { name: 'View all' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible()
  })
})
