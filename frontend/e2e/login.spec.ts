import { expect, test, type Page } from '@playwright/test'

/**
 * Authentication — end-to-end against the live API.
 *
 * This is the only screen reachable without a session, so it carries the
 * guards: the success path, the API's rejection message, session persistence
 * across a reload, sign-out, native (browser) validation, and the fact that a
 * non-admin never even sees the admin-only navigation.
 */

const ADMIN = { email: 'admin@milkleger.app', password: 'Admin@12345' }
const STAFF = { email: 'staff@milkleger.app', password: 'Staff@12345' }

async function signIn(page: Page, who: { email: string; password: string }) {
  await page.goto('/')
  await page.getByLabel('Email').fill(who.email)
  await page.getByLabel('Password').fill(who.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

test.describe('Sign in', () => {
  test('the demo credentials sign in and land on the dashboard', async ({ page }) => {
    await page.goto('/')

    // The form, not a redirect — nothing is stored yet.
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toBeVisible()
    await expect(page.getByText('Demo workspace')).toBeVisible()

    await page.getByRole('button', { name: 'Fill demo credentials' }).click()
    await expect(page.getByLabel('Email')).toHaveValue(ADMIN.email)
    await expect(page.getByLabel('Password')).toHaveValue(ADMIN.password)

    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toHaveCount(0)

    // The chrome identifies the session that was actually created.
    await page.getByRole('button', { name: 'Account menu' }).click()
    await expect(page.getByText(ADMIN.email)).toBeVisible()
    await page.keyboard.press('Escape')
  })

  test('a wrong password is rejected with the API message and no session', async ({ page }) => {
    await signIn(page, { email: ADMIN.email, password: 'definitely-not-the-password' })

    const alert = page.getByRole('alert')
    await expect(alert).toBeVisible()
    await expect(alert).toContainText('Incorrect email or password')

    // Still on the form, and the protected area is still protected.
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toBeVisible()
    await page.goto('/sales')
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toBeVisible()
  })

  test('the session survives a reload and is dropped on sign-out', async ({ page }) => {
    await signIn(page, ADMIN)
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

    // A reload re-bootstraps from the stored tokens rather than bouncing to login.
    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toHaveCount(0)

    await page.getByRole('button', { name: 'Account menu' }).click()
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toBeVisible()

    // Signing out clears the session, so a protected route redirects again.
    await page.goto('/collections')
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toBeVisible()
  })

  test('an empty form is stopped by native validation, not by a request', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Sign in' }).click()

    // The browser refuses to submit, so no request is made and no API error appears.
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(page.getByRole('heading', { level: 2, name: 'Sign in' })).toBeVisible()

    const emailBlocksSubmit = await page
      .getByLabel('Email')
      .evaluate((el) => !(el as HTMLInputElement).checkValidity())
    const passwordBlocksSubmit = await page
      .getByLabel('Password')
      .evaluate((el) => !(el as HTMLInputElement).checkValidity())
    expect(emailBlocksSubmit).toBe(true)
    expect(passwordBlocksSubmit).toBe(true)
  })
})

test.describe('A staff account', () => {
  test('signs in but never sees the administrator-only navigation', async ({ page }) => {
    await signIn(page, STAFF)
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible()

    // Admin-only entries are filtered out of the sidebar before render.
    await expect(page.getByRole('link', { name: 'Audit log' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)

    // Ordinary operational screens stay reachable.
    await expect(page.getByRole('link', { name: 'Collections' })).toBeVisible()
    await page.getByRole('button', { name: 'Account menu' }).click()
    await expect(page.getByText(STAFF.email)).toBeVisible()
    await page.keyboard.press('Escape')
  })
})
