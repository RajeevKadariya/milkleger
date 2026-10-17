import { expect, test, type Page } from '@playwright/test'

/**
 * Users (administrator-only) — end-to-end against the live API.
 *
 * The write spec creates a clearly-labelled `ZZ-QA …` account, changes its role,
 * then deactivates it (the API never hard-deletes a user, so an **inactive**
 * throwaway row remains — same convention as the Directory and Expenses specs).
 * Duplicate-email rejection is exercised too: the API answers 409 and writes
 * nothing.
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

async function gotoUsers(page: Page) {
  await page.getByRole('link', { name: 'Users' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible()
}

const rowFor = (page: Page, text: string) => page.locator('tbody tr', { hasText: text }).first()

test.describe('Users (administrator)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAdmin(page)
    await gotoUsers(page)
  })

  test('lists accounts with their role, status and the signed-in marker', async ({ page }) => {
    const adminRow = rowFor(page, 'admin@milkleger.app')
    await expect(adminRow).toBeVisible()
    await expect(adminRow).toContainText('Administrator')
    await expect(adminRow).toContainText('Active')
    await expect(adminRow.getByText('You', { exact: true })).toBeVisible()

    const staffRow = rowFor(page, 'staff@milkleger.app')
    await expect(staffRow).toBeVisible()
    await expect(staffRow).toContainText('Staff')
  })

  test('filters by role and searches by name', async ({ page }) => {
    await page.getByLabel('Role').click()
    await page.getByRole('option', { name: 'Staff' }).click()

    await expect(rowFor(page, 'staff@milkleger.app')).toBeVisible()
    await expect(rowFor(page, 'admin@milkleger.app')).toHaveCount(0)

    await page.getByLabel('Role').click()
    await page.getByRole('option', { name: 'All roles' }).click()
    await page.getByLabel('Search').fill('counter')
    await expect(rowFor(page, 'staff@milkleger.app')).toBeVisible()
    await expect(page.locator('tbody tr')).toHaveCount(1)
  })

  test('your own account cannot be deactivated or demoted', async ({ page }) => {
    const adminRow = rowFor(page, 'admin@milkleger.app')
    // No deactivate affordance on your own row (the API would answer 409).
    await expect(adminRow.getByRole('button', { name: /deactivate/i })).toHaveCount(0)

    await adminRow.getByRole('button', { name: /^Edit / }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByRole('heading', { name: /Edit Dairy Administrator/ })).toBeVisible()
    await expect(dialog.getByRole('combobox', { name: 'Role' })).toBeDisabled()
    await expect(dialog.getByRole('switch', { name: 'Active' })).toBeDisabled()
    await expect(dialog.getByText('You cannot change your own role.')).toBeVisible()
    await expect(dialog.getByText('You cannot deactivate your own account.')).toBeVisible()

    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })

  test('validates the create form and surfaces a duplicate email from the API', async ({ page }) => {
    const dialog = page.getByRole('dialog')

    await page.getByRole('button', { name: 'New user' }).first().click()
    await dialog.getByRole('button', { name: 'Create user' }).click()
    await expect(dialog.getByText('Enter a name (minimum 2 characters).')).toBeVisible()
    await expect(dialog.getByText('Enter an email address.')).toBeVisible()
    await expect(dialog.getByText('Use at least 8 characters.')).toBeVisible()

    // The email is unique in the database, so the API answers 409 and writes nothing.
    await dialog.getByLabel('Full name').fill('ZZ-QA Duplicate Probe')
    await dialog.getByLabel('Email').fill('admin@milkleger.app')
    await dialog.getByRole('textbox', { name: 'Password', exact: true }).fill('LongEnough123')
    await dialog.getByRole('textbox', { name: 'Confirm password' }).fill('LongEnough123')
    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(dialog.getByRole('alert')).toContainText('already exists')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toBeHidden()
  })

  test('creates an account, changes its role, then deactivates it', async ({ page }) => {
    const stamp = Date.now()
    const name = `ZZ-QA User ${stamp}`
    const email = `zz-qa-${stamp}@example.com`

    await page.getByRole('button', { name: 'New user' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Full name').fill(name)
    await dialog.getByLabel('Email').fill(email)
    await dialog.getByRole('textbox', { name: 'Password', exact: true }).fill('Zz-Qa-Pass-123')
    await dialog.getByRole('textbox', { name: 'Confirm password' }).fill('Zz-Qa-Pass-123')
    await dialog.getByRole('button', { name: 'Create user' }).click()

    await expect(page.getByText('User created')).toBeVisible()
    await page.getByLabel('Search').fill(String(stamp))
    const row = rowFor(page, email)
    await expect(row).toBeVisible()
    await expect(row).toContainText('Staff')
    await expect(row).toContainText('Active')

    // Promote to administrator, then demote again (real PATCHes of `role`),
    // so the throwaway account is left with the least privilege.
    await row.getByRole('button', { name: /^Edit / }).click()
    await dialog.getByRole('combobox', { name: 'Role' }).click()
    await page.getByRole('option', { name: 'Administrator' }).click()
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByText('User updated')).toBeVisible()
    await expect(rowFor(page, email)).toContainText('Administrator')

    await rowFor(page, email).getByRole('button', { name: /^Edit / }).click()
    await dialog.getByRole('combobox', { name: 'Role' }).click()
    await page.getByRole('option', { name: 'Staff' }).click()
    await dialog.getByRole('button', { name: 'Save changes' }).click()
    await expect(rowFor(page, email)).toContainText('Staff')

    // Deactivate through the confirm dialog (soft delete — the account is kept).
    await rowFor(page, email).getByRole('button', { name: /^Deactivate / }).click()
    const confirm = page.getByRole('dialog')
    await expect(confirm.getByText(`Deactivate ${name}?`)).toBeVisible()
    await confirm.getByRole('button', { name: 'Deactivate' }).click()
    await expect(page.getByText(`${email} deactivated`)).toBeVisible()
    await expect(rowFor(page, email)).toContainText('Inactive')
  })
})

test.describe('Users (staff)', () => {
  test('is blocked from the screen, and the nav link is hidden', async ({ page }) => {
    await loginStaff(page)

    // The sidebar hides admin-only entries, so navigate by URL.
    await page.goto('/users')
    await expect(page.getByText('Administrators only')).toBeVisible()
    await expect(page.getByRole('button', { name: 'New user' })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0)
  })
})
