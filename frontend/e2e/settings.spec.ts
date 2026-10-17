import { expect, test, type Page } from '@playwright/test'

/**
 * Settings — end-to-end against the live API.
 *
 * Settings are stored in the database, so the write spec changes a value and
 * then restores the original, leaving the workspace exactly as it found it.
 * Every change is audited by the API (`setting.update`).
 */

async function loginAdmin(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

async function loginStaff(page: Page) {
  await page.goto('/')
  await page.getByLabel('Email').fill('staff@milkleger.app')
  await page.getByLabel('Password').fill('Staff@12345')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

async function goto(page: Page, label: string) {
  await page.getByRole('link', { name: label }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: label })).toBeVisible()
}

test.describe('Settings (administrator)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAdmin(page)
    await goto(page, 'Settings')
  })

  test('renders the configuration groups, controls and account details', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Business profile' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Operations' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Access & security' })).toBeVisible()

    await expect(page.getByLabel('Business name')).toBeVisible()
    await expect(page.getByLabel('Default milk rate')).toBeVisible()
    await expect(page.getByRole('switch', { name: 'Low-stock alerts' })).toBeVisible()

    await expect(page.getByText('All changes saved.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Change password' })).toBeVisible()
  })

  test('blocks an invalid value with an inline error and no write', async ({ page }) => {
    const name = page.getByLabel('Business name')
    await name.fill('X')

    await expect(page.getByText('Enter at least 2 characters.')).toBeVisible()
    await expect(page.getByText('Fix the highlighted fields to save.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled()

    // Discard the invalid draft; nothing was sent to the API.
    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page.getByText('All changes saved.')).toBeVisible()
  })

  test('lists the product catalogue in the raw-milk picker', async ({ page }) => {
    await page.getByRole('combobox', { name: 'Raw milk product' }).click()

    await expect(page.getByRole('option', { name: /none — disable stock intake/i })).toBeVisible()
    await expect(page.getByRole('option').nth(1)).toBeVisible()

    await page.keyboard.press('Escape')
  })

  test('saves a change, persists it, then restores the original value', async ({ page }) => {
    const name = page.getByLabel('Business name')
    const original = await name.inputValue()
    const probe = `ZZ-QA Dairy ${Date.now()}`

    await name.fill(probe)
    await expect(page.getByText('1 unsaved change')).toBeVisible()
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Setting saved')).toBeVisible()

    // Survives a full page load (written to the database, not just the draft).
    await page.reload()
    await expect(page.getByLabel('Business name')).toHaveValue(probe)

    // Restore, so the workspace is left as it was found.
    await page.getByLabel('Business name').fill(original)
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('Setting saved')).toBeVisible()
    await page.reload()
    await expect(page.getByLabel('Business name')).toHaveValue(original)
  })

  test('the change-password dialog validates without writing', async ({ page }) => {
    await page.getByRole('button', { name: 'Change password' }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: 'Change password' })).toBeVisible()

    await dialog.getByRole('textbox', { name: 'Current password' }).fill('Admin@12345')
    await dialog.getByRole('textbox', { name: 'New password', exact: true }).fill('short')
    await dialog.getByRole('textbox', { name: 'Confirm new password' }).fill('short')
    await dialog.getByRole('button', { name: 'Update password' }).click()
    await expect(dialog.getByRole('alert')).toHaveText(
      'New password must be at least 8 characters.',
    )

    await dialog.getByRole('textbox', { name: 'New password', exact: true }).fill('LongEnough123')
    await dialog.getByRole('textbox', { name: 'Confirm new password' }).fill('Different123')
    await dialog.getByRole('button', { name: 'Update password' }).click()
    await expect(dialog.getByRole('alert')).toHaveText('New passwords do not match.')

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })
})

test.describe('Settings (staff)', () => {
  test('is read-only for non-administrators', async ({ page }) => {
    await loginStaff(page)
    await goto(page, 'Settings')

    await expect(page.getByText(/only administrators can change these settings/i)).toBeVisible()
    await expect(page.getByLabel('Business name')).toBeDisabled()
    await expect(page.getByRole('switch', { name: 'Low-stock alerts' })).toBeDisabled()
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)

    // Everyone can still change their own password.
    await expect(page.getByRole('button', { name: 'Change password' })).toBeVisible()
  })
})
