const { randomUUID } = require('node:crypto')
const { test, expect } = require('playwright/test')

async function signIn(page, token) {
  await page.goto('/')
  await page.getByLabel('OAuth Provider Access Token').fill(token)
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await expect(page.getByRole('heading', { name: 'Find a Lesson' })).toBeVisible()
}

async function confirmLesson(educator, pupil) {
  const id = randomUUID()
  const subject = 'Algebra ' + id.slice(0, 8)
  await signIn(educator, 'educator-' + id)
  await educator.getByRole('button', { name: 'Create Lesson' }).click()
  await educator.getByLabel('Subject').fill(subject)
  await educator.getByLabel('Token Price').fill('5')
  await educator.getByRole('button', { name: 'Publish Lesson' }).click()
  await expect(educator.getByRole('heading', { name: subject })).toBeVisible()

  await signIn(pupil, 'pupil-' + id)
  await pupil.getByLabel('Subject').fill(subject)
  const search = pupil.waitForResponse(response => {
    const url = new URL(response.url())
    return url.pathname === '/api/lessons' && url.searchParams.get('subject') === subject
  })
  await pupil.getByRole('button', { name: 'Search', exact: true }).click()
  expect((await search).status()).toBe(200)
  const lesson = pupil.getByRole('article').filter({ hasText: subject })
  await lesson.getByRole('button', { name: 'View & Book' }).click()
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 16)
  await pupil.getByLabel('Preferred Start Time').fill(tomorrow)
  await pupil.getByRole('button', { name: 'Request Booking' }).click()
  const request = pupil.getByRole('article')
  await expect(request.getByText('PENDING', { exact: true })).toBeVisible()
  const title = await request.getByText(/^Booking /).innerText()
  const bookingId = title.replace(/^Booking /, '').trim()

  await educator.getByRole('button', { name: 'My Bookings' }).click()
  await expect(educator.getByRole('heading', { name: 'My Bookings' })).toBeVisible()
  // The current page uses ID lookup until the booking list is added in #217.
  const lookup = educator.getByLabel('Booking ID')
  if (await lookup.isVisible()) {
    await lookup.fill(bookingId)
    await educator.getByRole('button', { name: 'Load Booking' }).click()
  }
  const booking = educator.getByRole('article').filter({ hasText: title })
  await booking.getByRole('button', { name: 'Confirm Booking' }).click()
  await expect(booking.getByText('CONFIRMED', { exact: true })).toBeVisible()
  return { booking, title }
}

async function checkWallet(pupil, title, available, held, entry) {
  await expect(pupil.getByTestId('available-balance')).toHaveText(available + ' tokens')
  await expect(pupil.getByTestId('held-tokens')).toHaveText(held + ' tokens')
  const rows = pupil.getByRole('listitem').filter({ hasText: title })
  await expect(rows.filter({ hasText: entry })).toHaveCount(1)
}

test('confirming a lesson holds five pupil tokens in escrow', async ({ page, browser }) => {
  const pupil = await browser.newPage()
  const { title } = await confirmLesson(page, pupil)
  await pupil.getByRole('button', { name: 'Wallet' }).click()
  await checkWallet(pupil, title, 5, 5, 'Escrow Hold')
  await pupil.close()
})

test('cancelling a confirmed lesson refunds the pupil once', async ({ page, browser }) => {
  const pupil = await browser.newPage()
  const { booking, title } = await confirmLesson(page, pupil)
  await pupil.getByRole('button', { name: 'Wallet' }).click()
  await checkWallet(pupil, title, 5, 5, 'Escrow Hold')
  await booking.getByRole('button', { name: 'Cancel Booking' }).click()
  await expect(booking.getByText('CANCELLED', { exact: true })).toBeVisible()
  await pupil.getByRole('button', { name: 'Refresh' }).click()
  await checkWallet(pupil, title, 10, 0, 'Escrow Refund')
  await pupil.close()
})
