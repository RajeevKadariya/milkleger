import { expect, test, type Page } from '@playwright/test'

/**
 * Daily delivery register — read-only end-to-end coverage.
 *
 * A fixed, long-past date is used so this spec never collides with a register
 * someone confirmed while using the workspace, and nothing is ever confirmed
 * here. Draft edits live in localStorage only and are discarded at the end.
 */

const TEST_DATE = '2020-01-01'

async function loginAdmin(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

async function openRegister(page: Page) {
  await page.getByRole('link', { name: 'Deliveries' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'Daily deliveries' })).toBeVisible()
  await page.getByLabel('Delivery date').fill(TEST_DATE)
  await page.getByRole('radio', { name: 'Morning' }).click()
  await expect(page.locator('tbody tr').first()).toBeVisible()
  // A draft may survive a failed previous run; always start clean.
  const discard = page.getByRole('button', { name: 'Discard draft' })
  if (await discard.isVisible().catch(() => false)) await discard.click()
}

test.describe('Daily deliveries', () => {
  test('prefills, edits only the exceptions, skips, and restores a draft', async ({ page }) => {
    await loginAdmin(page)
    await openRegister(page)

    const firstRow = page.locator('tbody tr').first()
    const quantity = firstRow.getByLabel(/Today's quantity for/)
    const usualCell = firstRow.locator('td').nth(1)
    const usual = await usualCell.innerText()
    const before = Number(await quantity.inputValue())

    await quantity.fill(String(before + 1))
    await quantity.blur()

    // The row is flagged and the saved "usual" quantity is untouched.
    await expect(firstRow.getByText('changed')).toBeVisible()
    await expect(usualCell).toHaveText(usual)
    await expect(page.getByText('1 changed').first()).toBeVisible()

    // "Only changes" narrows the table to the row just edited.
    await page.locator('#only-changed').click()
    await expect(page.locator('tbody tr')).toHaveCount(1)
    await page.locator('#only-changed').click()
    await expect(page.locator('tbody tr').first()).toBeVisible()

    // A skipped row keeps its place in the register but contributes nothing.
    await firstRow.getByRole('button', { name: /Skip .* today/ }).click()
    await expect(firstRow.getByText('Skipped')).toBeVisible()
    await expect(firstRow.getByText('Not delivered')).toBeVisible()

    // The draft (including the skip) survives a reload.
    await page.reload()
    await page.getByLabel('Delivery date').fill(TEST_DATE)
    await page.getByRole('radio', { name: 'Morning' }).click()
    await expect(page.getByText(/Unsaved draft restored from/)).toBeVisible()
    await expect(page.locator('tbody tr').first().getByText('Skipped')).toBeVisible()

    await page.getByRole('button', { name: 'Discard draft' }).click()
    await expect(page.getByText(/Unsaved draft restored from/)).toHaveCount(0)
    await expect(page.locator('tbody tr').first().getByLabel(/Today's quantity for/)).toHaveValue(
      String(before),
    )
  })

  test('adds a one-off product without touching the usual order', async ({ page }) => {
    await loginAdmin(page)
    await openRegister(page)

    await page.getByRole('button', { name: 'Add product' }).click()
    const dialog = page.getByRole('dialog')
    await expect(
      dialog.getByRole('heading', { name: 'Add a product to the register' }),
    ).toBeVisible()

    await dialog.getByLabel('Customer for the extra product').click()
    await page.getByRole('option').first().click()
    await dialog.getByLabel(/Quantity/).fill('0.5')
    await dialog.getByRole('button', { name: 'Add to register' }).click()

    await expect(page.locator('tbody').getByText('extra', { exact: true })).toHaveCount(1)
    await expect(page.getByText(/1 extra product added/)).toBeVisible()

    // The extra is a draft only; discarding removes it and leaves no register.
    const discard = page.getByRole('button', { name: 'Discard draft' })
    await expect(discard).toBeVisible()
    await discard.click()
    await expect(page.locator('tbody').getByText('extra', { exact: true })).toHaveCount(0)
  })

  test('opens the management and confirmation dialogs without writing', async ({ page }) => {
    await loginAdmin(page)
    await openRegister(page)

    await page.getByRole('button', { name: 'Manage regulars' }).click()
    const manage = page.getByRole('dialog')
    await expect(manage.getByRole('heading', { name: 'Regular delivery customers' })).toBeVisible()
    await expect(manage.getByRole('button', { name: 'Add' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(manage).toHaveCount(0)

    await page.getByRole('button', { name: /Set .* usual quantity/ }).first().click()
    await expect(page.getByRole('heading', { name: 'Change usual daily quantity' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()

    await page.getByRole('button', { name: 'Confirm register' }).click()
    const review = page.getByRole('dialog')
    await expect(review.getByRole('heading', { name: /Confirm morning deliveries/ })).toBeVisible()
    await expect(review.getByRole('button', { name: 'Confirm register' })).toBeVisible()
    await review.getByRole('button', { name: 'Keep editing' }).click()
    await expect(review).toHaveCount(0)
  })
})
