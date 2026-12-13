import { expect, test, type Page } from '@playwright/test';

const DESKTOP = { width: 1280, height: 850 };
const PHONE = { width: 390, height: 844 };

/** Waits for fonts and every picture on screen, then saves one frame. */
async function shot(page: Page, name: string, fullPage = false) {
  // Booking can leave the page scrolled; each picture starts from the top.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() =>
    [...document.images]
      .filter((i) => i.getBoundingClientRect().top < window.innerHeight)
      .every((i) => i.complete),
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: `../docs/screenshots/${name}.png`, fullPage });
}

/** Opens an event by its name, the way a search result would. */
async function openEvent(page: Page, name: string) {
  await page.goto(`/events?name=${encodeURIComponent(name)}`);
  await page.getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function payByCard(page: Page) {
  const checkout = page.getByRole('dialog', { name: 'Payment' });
  await checkout.getByLabel('Card number').fill('4111 1111 1111 1111');
  await checkout.getByLabel('Expiry (MM/YY)').fill('12/39');
  await checkout.getByLabel('CVV').fill('123');
  await checkout.getByRole('button', { name: /^Pay / }).click();
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
}

test('capture application screens', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(DESKTOP);
  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Try as a customer' })).toBeVisible();
  await shot(page, '01-sign-in');

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Priya Shah');
  await page.getByLabel('Email').fill('priya@example.test');
  await page.getByLabel('Password').fill('demo-password');
  await page.getByLabel('Age').fill('27');
  await page.getByRole('checkbox', { name: /I agree/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeAttached();
  await expect(page.getByRole('article').first()).toBeVisible();
  await shot(page, '03-events');

  await page.getByRole('link', { name: 'Bookit home' }).click();
  await expect(page.getByText('What’s happening across India?')).toBeVisible();
  await shot(page, '02-home');

  await page.getByRole('searchbox', { name: 'Search events' }).fill('night');
  await expect(page.getByRole('region', { name: 'Search suggestions' })).toBeVisible();
  await shot(page, '04-live-search');

  // A film: choose seats, pay, and see the confirmation.
  await openEvent(page, 'Dune: Part Two');
  await page.getByRole('button', { name: 'Seat E6', exact: true }).click();
  await page.getByRole('button', { name: 'Seat E7', exact: true }).click();
  await shot(page, '05-film-seats');
  await page.getByRole('button', { name: 'Book seats' }).click();
  await shot(page, '08-payment');
  await payByCard(page);
  await expect(page.getByText('You’re going!')).toBeVisible();
  await shot(page, '09-booking-confirmed');

  await openEvent(page, 'Mumbai vs Chennai: T20 Night');
  await page
    .getByRole('group', { name: 'Select a stand' })
    .getByRole('button', { name: /Pavilion/ })
    .click();
  await page.getByRole('button', { name: 'One ticket more' }).click();
  await shot(page, '06-cricket-stands');

  await openEvent(page, 'Monsoon Sessions Live');
  await page
    .getByRole('group', { name: 'Ticket type' })
    .getByRole('button', { name: /Gold/ })
    .click();
  await shot(page, '07-concert-tickets');

  await page.goto('/bookings');
  await expect(page.getByRole('button', { name: /Cancel booking/ })).toBeVisible();
  await shot(page, '10-my-bookings');

  await page.goto('/policies');
  await expect(page.getByRole('link', { name: 'Privacy policy' })).toBeVisible();
  await shot(page, '11-policies', true);

  await page.setViewportSize(PHONE);
  await page.goto('/events');
  await expect(page.getByRole('article').first()).toBeVisible();
  await shot(page, '15-mobile-events');
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await openEvent(page, 'Dune: Part Two');
  await page.getByRole('button', { name: 'Seat G6', exact: true }).click();
  await shot(page, '16-mobile-seats');
  expect(await overflow()).toBeLessThanOrEqual(0);

  await page.setViewportSize(DESKTOP);
  await page.goto('/events');
  await signOut(page);
  await page.goto('/login');
  await page.getByLabel('Email').fill('admin@example.test');
  await page.getByLabel('Password').fill('e2e-admin-pass');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
  await page.goto('/admin');
  await expect(page.getByRole('group', { name: 'Revenue', exact: true })).toBeVisible();
  await shot(page, '17-admin-overview');
  await page.goto('/admin/events');
  await expect(page.getByText('events in total')).toBeVisible();
  await shot(page, '12-admin-inventory');

  await page.getByRole('searchbox', { name: 'Search inventory' }).fill('Dune');
  await page.getByRole('link', { name: 'Edit Dune: Part Two' }).click();
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeVisible();
  await shot(page, '13-admin-edit-event');
  await page.getByRole('button', { name: 'Crop current cover' }).click();
  await expect(page.getByRole('img', { name: 'Cover being cropped' })).toBeVisible();
  await shot(page, '14-admin-crop-cover');
});
