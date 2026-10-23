import { expect, test, type Page } from '@playwright/test'

/**
 * Audit log (administrator-only, append-only) — end-to-end against the live API.
 *
 * The trail itself is read-only, so most specs write nothing. The diff spec is
 * the exception: it changes the business name (which guarantees a
 * `setting.update` entry carrying a before/after payload) and **restores it**,
 * the same convention the Settings spec uses. The two audit rows it creates are
 * immutable by design — that is what an audit log is.
 *
 * Assertions are written to tolerate the workspace being used concurrently:
 * filters are asserted by checking *every* visible row, never by assuming this
 * test is the only writer.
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

async function gotoAudit(page: Page) {
  await page.getByRole('link', { name: 'Audit log' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible()
}

test.describe('Audit log (administrator)', () => {
  test.beforeEach(async ({ page }) => {
    await loginAdmin(page)
    await gotoAudit(page)
  })

  test('lists the trail with readable actions, entities and paging', async ({ page }) => {
    await expect(page.locator('tbody tr').first()).toBeVisible()

    // The workspace has far more than one page of history, so the pager is
    // showing a real total rather than a placeholder.
    const pager = page.getByText(/Page 1 of/)
    await expect(pager).toBeVisible()
    const pages = Number((await pager.innerText()).match(/of\s+([\d,]+)/)?.[1]?.replace(/,/g, ''))
    expect(pages).toBeGreaterThan(1)

    // Signing in is recorded, so this entry always exists by now.
    await expect(page.getByText('Signed in').first()).toBeVisible()

    // Machine codes are translated, not shown raw.
    await expect(page.getByText('auth.login')).toHaveCount(0)
    await expect(page.getByText('sale.create')).toHaveCount(0)

    // Every entity cell uses one of the curated labels.
    await expect(page.locator('tbody tr td:nth-child(3)').first()).toBeVisible()
    await expect(
      page
        .locator('tbody tr td:nth-child(3)')
        .filter({
          hasNotText:
            /^(User|Sale|Payment|Customer|Product|Expense|Farmer|Milk collection|Production batch|Delivery register|Delivery profile|Setting|Farmer payment)\b/,
        }),
    ).toHaveCount(0)
  })

  test('filters by action, entity and free text against the API', async ({ page }) => {
    // Action — every visible row must match the chosen action. The retrying
    // assertions also cover the refetch, so no stale page can satisfy them.
    await page.getByLabel('Action').click()
    await page.getByRole('option', { name: 'Signed in', exact: true }).click()
    await expect(
      page.locator('tbody tr td:nth-child(2)').filter({ hasText: 'Signed in' }).first(),
    ).toBeVisible()
    await expect(
      page.locator('tbody tr td:nth-child(2)').filter({ hasNotText: 'Signed in' }),
    ).toHaveCount(0)

    await page.getByLabel('Action').click()
    await page.getByRole('option', { name: 'All actions', exact: true }).click()
    await expect(page.getByLabel('Action')).toHaveText('All actions')

    // Entity type — grouped picker, server-side filter.
    await page.getByLabel('Entity type').click()
    await page.getByRole('option', { name: 'Milk collection', exact: true }).click()
    await expect(
      page.locator('tbody tr td:nth-child(3)').filter({ hasText: 'Milk collection' }).first(),
    ).toBeVisible()
    await expect(
      page.locator('tbody tr td:nth-child(3)').filter({ hasNotText: 'Milk collection' }),
    ).toHaveCount(0)

    await page.getByLabel('Entity type').click()
    await page.getByRole('option', { name: 'All entities', exact: true }).click()
    await expect(page.getByLabel('Entity type')).toHaveText('All entities')

    // Free text — the API searches summary, actor email and entity id.
    await page.getByLabel('Search').fill('INV-')
    await expect(
      page.locator('tbody tr td:nth-child(5)').filter({ hasText: 'INV-' }).first(),
    ).toBeVisible()
    await expect(
      page.locator('tbody tr td:nth-child(5)').filter({ hasNotText: 'INV-' }),
    ).toHaveCount(0)

    // Clearing restores the unfiltered trail.
    await page.getByRole('button', { name: 'Clear filters' }).first().click()
    await expect(page.getByLabel('Search')).toHaveValue('')
    await expect(page.getByLabel('Action')).toHaveText('All actions')
    await expect(page.getByLabel('Entity type')).toHaveText('All entities')
  })

  test('opens a recorded event that has no field-level payload', async ({ page }) => {
    await page.getByLabel('Action').click()
    await page.getByRole('option', { name: 'Signed in', exact: true }).click()
    await expect(page.locator('tbody tr').first()).toBeVisible()

    await page.getByRole('button', { name: /^View details for/ }).first().click()
    const sheet = page.getByRole('dialog')

    // The raw code stays visible alongside the human label.
    await expect(sheet.getByText('auth.login')).toBeVisible()
    // A sign-in carries no changes payload.
    await expect(
      sheet.getByText('No field-level detail was recorded for this event.'),
    ).toBeVisible()
    for (const label of ['When', 'Actor', 'Entity', 'IP address', 'Event']) {
      await expect(sheet.getByText(label, { exact: true })).toBeVisible()
    }

    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
  })

  test('shows the before/after diff of a change, then restores it', async ({ page }) => {
    await page.getByRole('link', { name: 'Settings' }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()

    const name = page.getByLabel('Business name')
    const original = await name.inputValue()
    const probe = `ZZ-QA Audit ${Date.now()}`

    try {
      await name.fill(probe)
      await page.getByRole('button', { name: 'Save changes' }).click()
      await expect(page.getByText('Setting saved').first()).toBeVisible()

      await gotoAudit(page)
      await page.getByLabel('Action').click()
      await page.getByRole('option', { name: 'Setting changed', exact: true }).click()
      await page.getByLabel('Search').fill(probe)
      await expect(page.locator('tbody tr')).toHaveCount(1)

      await page.getByRole('button', { name: /^View details for/ }).first().click()
      const sheet = page.getByRole('dialog')
      await expect(sheet.getByText('What changed')).toBeVisible()

      const diff = sheet.locator('tbody tr').first()
      await expect(diff).toContainText('Value')
      await expect(diff).toContainText(original)
      await expect(diff).toContainText(probe)

      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden()
    } finally {
      // Leave the workspace exactly as it was found.
      await page.getByRole('link', { name: 'Settings' }).first().click()
      const field = page.getByLabel('Business name')
      if ((await field.inputValue()) !== original) {
        await field.fill(original)
        await page.getByRole('button', { name: 'Save changes' }).click()
        // A reload proves the restore reached the database, not just the form.
        await page.reload()
        await expect(page.getByLabel('Business name')).toHaveValue(original)
      }
    }
  })
})

test.describe('Audit log (staff)', () => {
  test('is blocked from the trail, and the nav link is hidden', async ({ page }) => {
    await loginStaff(page)

    // The sidebar hides admin-only entries, so navigate by URL.
    await page.goto('/audit')
    await expect(page.getByText('Administrators only')).toBeVisible()
    await expect(page.locator('tbody tr')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Audit log' })).toHaveCount(0)
  })
})
