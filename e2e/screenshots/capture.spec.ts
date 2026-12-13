import { expect, test, type Page } from '@playwright/test';

const shot = async (page: Page, name: string, fullPage = true) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `../docs/screenshots/${name}.png`, fullPage });
};

const openAccountMenu = (page: Page) => page.getByRole('button', { name: 'Account menu' }).click();

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
}

test('capture application screens', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/');
  await shot(page, '01-welcome');

  await page.goto('/register');
  await page.getByLabel('Full name').fill('Priya Shah');
  await page.getByLabel('Email').fill('priya@example.test');
  await page.getByLabel('Password').fill('demo-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  await expect(page.getByRole('article').first()).toBeVisible();
  await shot(page, '02-events');

  await page.getByRole('link', { name: 'Bookit home' }).click();
  await expect(page.getByText('What’s happening across India?')).toBeVisible();
  await shot(page, '03-home');

  const search = page.getByRole('searchbox', { name: 'Search events' });
  await search.fill('Monsoon Sessions');
  await search.press('Enter');
  await page.getByRole('link', { name: 'Monsoon Sessions Live' }).click();
  await page.getByRole('button', { name: 'One ticket more' }).click();
  await shot(page, '04-event-detail');
  await page.getByRole('button', { name: 'Confirm booking' }).click();
  await page.getByLabel('Card number').fill('4111 1111 1111 1111');
  await page.getByLabel('Expiry (MM/YY)').fill('12/39');
  await page.getByLabel('CVV').fill('123');
  await page.getByRole('button', { name: /^Pay / }).click();
  await expect(page.getByText('You’re going!')).toBeVisible();
  await shot(page, '05-booking-confirmed');

  await page.getByRole('link', { name: 'View my bookings' }).click();
  await expect(page.getByRole('button', { name: /Cancel booking/ })).toBeVisible();
  await shot(page, '06-my-bookings');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
  await shot(page, '09-mobile-events', false);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.setViewportSize({ width: 1280, height: 850 });
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, 'admin@example.test', 'e2e-admin-pass');
  await openAccountMenu(page);
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByText('events in total')).toBeVisible();
  await shot(page, '07-admin-inventory');
  await page.getByRole('link', { name: 'New event' }).click();
  await shot(page, '08-admin-new-event');
});
