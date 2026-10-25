import { expect, test, type Page } from '@playwright/test'

async function loginAdmin(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Fill demo credentials' }).click()
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
}

test.describe('Language preference', () => {
  test('switches the interface to conversational Nepali and persists it', async ({ page }) => {
    await loginAdmin(page)

    await page.getByRole('button', { name: 'Display preferences' }).click()
    await page.getByRole('radio', { name: 'नेपाली' }).click()

    await expect(page.getByRole('link', { name: 'ड्यासबोर्ड' }).first()).toBeVisible()
    await expect(page.getByRole('heading', { level: 1, name: 'ड्यासबोर्ड' })).toBeVisible()

    await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'ड्यासबोर्ड' })).toBeVisible()

    await page.getByRole('link', { name: 'सेटिङ' }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: 'सेटिङ' })).toBeVisible()
    await expect(page.getByRole('radiogroup', { name: 'भाषा' })).toBeVisible()

    await page.getByRole('main').getByRole('radio', { name: 'English' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Dashboard' }).first()).toBeVisible()
  })
})
