import { expect, test, type Page } from '@playwright/test'

/**
 * Notification center — end-to-end against the live API.
 *
 * Alerts are **derived from the dashboard payload** (low stock, credit-limit
 * breaches, an unbooked day, outstanding farmer payables) — never mock data —
 * so the specs assert the *behaviour* (each alert deep-links into a real screen;
 * "Mark all read" clears the badge and persists) rather than a fixed list, which
 * would depend on the workspace's current numbers.
 *
 * Read state lives in the persisted prefs store, and Playwright gives every test
 * a fresh context, so "unread" always starts clean.
 */

async function login(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
}

/** The four titles `useNotifications` can produce, as one matcher. */
const ANY_ALERT =
  /Low stock · |Credit limit exceeded · |No milk collected today|Farmer payables outstanding/

test.describe('Notification center', () => {
  test.beforeEach(async ({ page }) => {
    await login(page)
  })

  test('lists live alerts, and every alert opens the screen behind it', async ({ page }) => {
    const bell = page.getByRole('button', { name: /^Notifications \(\d+ unread\)$/ })
    await expect(bell).toBeVisible()

    // The seeded workspace has at least one alert (a product at/below its
    // reorder level), so the badge is a real count, not a placeholder zero.
    const label = (await bell.getAttribute('aria-label')) ?? ''
    expect(Number(/\((\d+) unread\)/.exec(label)?.[1] ?? '0')).toBeGreaterThan(0)

    await bell.click()
    await expect(page.getByText('Notifications', { exact: true })).toBeVisible()

    // A real derived alert is rendered — not the empty state.
    const alert = page.getByRole('button', { name: ANY_ALERT })
    await expect(alert.first()).toBeVisible()

    // …and following it lands on one of the four screens the alerts point at.
    await alert.first().click()
    await expect(page).toHaveURL(/\/(inventory|customers|collections|farmers)(\?|$)/)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  })

  test('"Mark all read" clears the badge and survives a reload', async ({ page }) => {
    const bell = page.getByRole('button', { name: /^Notifications \(/ })
    await bell.click()

    await page.getByRole('button', { name: 'Mark all read' }).click()

    // Badge gone, count zero, and the action itself disappears.
    await expect(page.getByRole('button', { name: 'Notifications (0 unread)' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Mark all read' })).toHaveCount(0)
    await expect(bell.locator('span')).toHaveCount(0)

    // Persisted (requirement: preferences survive a reload).
    await page.keyboard.press('Escape')
    await page.reload()
    await expect(page.getByRole('button', { name: 'Notifications (0 unread)' })).toBeVisible()

    // The alerts themselves are still listed — only their unread dot is gone.
    await page.getByRole('button', { name: 'Notifications (0 unread)' }).click()
    await expect(page.getByRole('button', { name: ANY_ALERT }).first()).toBeVisible()
  })
})
