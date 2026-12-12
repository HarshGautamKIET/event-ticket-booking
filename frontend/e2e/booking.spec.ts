import { expect, test, type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'

async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
}

test('attendee registers, filters, books two tickets, and cancels once', async ({ page }) => {
  await mkdir('../docs/screenshots', { recursive: true })
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Event Guest')
  await page.getByLabel('Email', { exact: true }).fill(`guest-${Date.now()}@example.com`)
  await page.getByLabel('Password', { exact: true }).fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'The Riverside Quartet' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Manage events' })).toHaveCount(0)
  await page.screenshot({ path: '../docs/screenshots/events-desktop.png', fullPage: true })

  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
    if (width === 390)
      await page.screenshot({ path: '../docs/screenshots/events-mobile.png', fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.getByLabel('Event name', { exact: true }).fill('Riverside')
  await page.getByRole('button', { name: 'Find events', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'The Last Platform' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Book tickets', exact: true }).click()
  await page.getByLabel('Number of tickets').fill('2')
  await expect(page.getByRole('dialog')).toContainText('₹2,500.00')
  await page.screenshot({ path: '../docs/screenshots/booking-dialog.png' })
  await page.getByRole('button', { name: 'Confirm booking' }).click()
  await expect(page.getByRole('status')).toContainText('Booking confirmed')
  await page.getByRole('link', { name: 'My bookings' }).click()
  await expect(page.getByText('2 tickets', { exact: true })).toBeVisible()
  await page.screenshot({ path: '../docs/screenshots/my-bookings.png', fullPage: true })
  await page.getByRole('button', { name: 'Cancel booking', exact: true }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel booking', exact: true })
    .click()
  await expect(page.getByRole('status')).toContainText('Booking cancelled')
  await expect(page.getByRole('button', { name: 'Cancel booking', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('heading', { name: 'Log in to your account' })).toBeVisible()
})

test('admin creates, edits, adds seats, and deletes an unbooked event', async ({ page }) => {
  test.skip(!process.env.E2E_ADMIN_PASSWORD, 'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD')
  await login(page, process.env.E2E_ADMIN_EMAIL!, process.env.E2E_ADMIN_PASSWORD!)
  await page.getByRole('link', { name: 'Manage events' }).click()
  await expect(page.getByRole('heading', { name: 'Manage events' })).toBeVisible()
  await page.screenshot({ path: '../docs/screenshots/admin-events.png', fullPage: true })
  await page.getByRole('button', { name: 'Add event', exact: true }).click()
  const name = `Browser Concert ${Date.now()}`
  await page.getByLabel('Event name', { exact: true }).fill(name)
  await page.getByLabel('Event code', { exact: true }).fill(`BROWSER-${Date.now()}`)
  await page.getByLabel('Venue', { exact: true }).fill('Test Hall')
  const date = new Date(Date.now() + 86400000 * 2)
  await page.getByLabel('Date and time (your local time)').fill(date.toISOString().slice(0, 16))
  await page.getByLabel('Ticket price (INR)').fill('500.25')
  await page.getByLabel('Seats available').fill('5')
  await page.getByRole('button', { name: 'Create event', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Event saved')
  let row = page.getByRole('row').filter({ hasText: name })
  await expect(row).toContainText('₹500.25')
  await row.getByRole('button', { name: `Edit ${name}` }).click()
  await page.getByLabel('Ticket price (INR)').fill('650.50')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(row).toContainText('₹650.50')
  await row.getByRole('button', { name: 'Add seats', exact: true }).click()
  await page.getByLabel('Seats to add').fill('7')
  await page.getByRole('dialog').getByRole('button', { name: 'Add seats', exact: true }).click()
  await expect(row.getByRole('cell', { name: '12', exact: true })).toBeVisible()
  await row.getByRole('button', { name: `Delete ${name}` }).click()
  await page.getByRole('button', { name: 'Delete event', exact: true }).click()
  await expect(row).toHaveCount(0)
})

test('login is keyboard-accessible and has no horizontal overflow on mobile', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  await page.screenshot({ path: '../docs/screenshots/login-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.getByLabel('Email', { exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused()
  await page.screenshot({ path: '../docs/screenshots/login-mobile.png', fullPage: true })
})
