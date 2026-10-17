import { expect, test, type Page } from '@playwright/test'

/**
 * Reports — end-to-end against the live API.
 *
 * Every report is read-only, so these specs exercise the range control, tab
 * switching, empty states and the authenticated CSV download. Nothing is
 * written to the database.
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

/** The visible tab pane (inactive panes are hidden with `display: none`). */
const panelOf = (page: Page) => page.locator('[role="tabpanel"][data-state="active"]')

test.describe('Reports', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
    await goto(page, 'Reports')
  })

  test('renders overview KPIs, the P&L and the range control', async ({ page }) => {
    const panel = panelOf(page)
    // KPI labels are asserted inside their own grid: the P&L table repeats the
    // same words ("Revenue", "Gross profit", "Net profit") as row labels.
    const kpis = panel.getByTestId('kpi-cards')
    await expect(kpis.getByText('Revenue', { exact: true })).toBeVisible()
    await expect(kpis.getByText('Gross profit', { exact: true })).toBeVisible()
    await expect(kpis.getByText('Net profit', { exact: true })).toBeVisible()
    await expect(kpis.getByText('Milk collected', { exact: true })).toBeVisible()

    await expect(panel.getByText('Profit & loss')).toBeVisible()
    await expect(panel.getByTestId('pnl-table')).toBeVisible()

    await expect(page.getByLabel('From date')).toBeVisible()
    await expect(page.getByLabel('To date')).toBeVisible()
  })

  test('every report tab renders rows, a totals row and an export', async ({ page }) => {
    for (const tab of ['Sales', 'Procurement', 'Production', 'Expenses', 'Products']) {
      await page.getByRole('tab', { name: tab }).click()
      const panel = panelOf(page)
      await expect(panel.locator('tbody tr').first()).toBeVisible()
      await expect(panel.locator('tfoot')).toBeVisible()
      await expect(panel.locator('tfoot')).toContainText('₹')
      await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeEnabled()
    }
  })

  test('a window with no data shows the empty state', async ({ page }) => {
    await page.getByRole('tab', { name: 'Sales' }).click()
    const panel = panelOf(page)

    await page.getByLabel('From date').fill('2020-01-01')
    await page.getByLabel('To date').fill('2020-01-31')

    await expect(panel.getByText('No sales in this range')).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  test('exports the active report as an authenticated CSV', async ({ page }) => {
    await page.getByRole('tab', { name: 'Expenses' }).click()
    const panel = panelOf(page)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      panel.getByRole('button', { name: 'Export CSV' }).click(),
    ])

    expect(download.suggestedFilename()).toMatch(/expenses.*\.csv$/)
    await expect(page.getByText('Export ready')).toBeVisible()
  })
})
