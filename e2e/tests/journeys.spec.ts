import { expect, test, type Page } from '@playwright/test';

const unique = Date.now().toString(36);
const customer = {
  name: 'Priya Shah',
  email: `priya-${unique}@example.test`,
  password: 'e2e-customer-pass',
};
const eventName = `Rooftop Sessions ${unique}`;

/** The account links (My bookings, Help, Admin, Sign out) live in the avatar menu. */
const openAccountMenu = (page: Page) => page.getByRole('button', { name: 'Account menu' }).click();

/** The one search box is in the top bar; Enter runs it. */
async function searchFor(page: Page, text: string) {
  const box = page.getByRole('searchbox', { name: 'Search events' });
  await box.fill(text);
  await box.press('Enter');
}

/** The mock checkout, with the card it approves. */
async function pay(page: Page) {
  const checkout = page.getByRole('dialog', { name: 'Payment' });
  await checkout.getByLabel('Card number').fill('4111 1111 1111 1111');
  await checkout.getByLabel('Expiry (MM/YY)').fill('12/39');
  await checkout.getByLabel('CVV').fill('123');
  await checkout.getByRole('button', { name: /^Pay / }).click();
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible();
}

const signInAdmin = (page: Page) => signIn(page, 'admin@example.test', 'e2e-admin-pass');

const card = (page: Page, name: string) => page.getByRole('article').filter({ hasText: name });

test.describe.configure({ mode: 'serial' });

test('a visitor tries both demo accounts in one click each', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'What’s happening across India?' })).toBeVisible();
  await page.goto('/login');
  await page.getByRole('button', { name: 'Try as a customer' }).click();
  await expect(page.getByRole('article').first()).toBeVisible();
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Sign out' }).click();

  await page.goto('/login');
  await page.getByRole('button', { name: 'Try as an admin' }).click();
  await expect(page.getByText(/You are the demo admin/)).toBeVisible();
  await page.getByRole('link', { name: 'Bookings' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Bookings' })).toBeVisible();
});

test('admin creates an event, adds seats and edits it', async ({ page }) => {
  await signInAdmin(page);
  await openAccountMenu(page);
  await page.getByRole('link', { name: 'Admin' }).click();
  await page.getByRole('link', { name: 'New event' }).click();

  // The inventory lists the latest events first, 20 per page. A date beyond every sample event
  // keeps the new event on the first page however large the sample catalogue grows.
  const later = new Date(Date.now() + 800 * 86_400_000).toISOString().slice(0, 10);
  await page.getByLabel('Event name').fill(eventName);
  await page.getByLabel('Event code').fill(`ROOF-${unique}`);
  await page.getByLabel('Venue').fill('Skyline Terrace');
  await page.getByLabel('Date and time').fill(`${later}T19:30`);
  await page.getByLabel('Ticket price (₹)').fill('450.50');
  await page.getByLabel('Total seats').fill('3');
  await page.getByRole('button', { name: 'Create event' }).click();

  await page.getByRole('button', { name: `Add seats to ${eventName}` }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('2');
  await page.getByRole('dialog').getByRole('button', { name: 'Add seats' }).click();
  await expect(page.getByText(`2 seats added to ${eventName}.`)).toBeVisible();

  await page.getByRole('link', { name: `Edit ${eventName}` }).click();
  await page.getByLabel('Venue').fill('Skyline Terrace, Pune');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible();
});

test('customer registers, searches, books and cancels', async ({ page }) => {
  // A guest can look round; an account is asked for only on booking.
  await page.goto('/events');
  await page.getByRole('article').first().getByRole('link').click();
  await expect(page.getByRole('button', { name: 'Sign in to book' })).toBeVisible();
  await page.goto('/register');
  await page.getByLabel('Full name').fill(customer.name);
  await page.getByLabel('Email').fill(customer.email);
  await page.getByLabel('Password').fill(customer.password);
  await page.getByLabel('Age').fill('27');
  await page.getByRole('checkbox', { name: /I agree/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByRole('banner').getByRole('link', { name: 'My bookings' })).toBeVisible();
  await expect(page.getByRole('banner').getByRole('link', { name: 'Admin' })).toHaveCount(0);

  await searchFor(page, 'rooftop');
  await expect(card(page, eventName)).toContainText('5 left');

  await card(page, eventName).getByRole('link', { name: eventName }).click();
  const dialog = page.getByRole('article');
  await dialog.getByRole('button', { name: 'One ticket more' }).click();
  await expect(dialog.getByLabel('Total price')).toHaveText('₹901.00');
  await dialog.getByRole('button', { name: 'Confirm booking' }).click();
  await pay(page);
  await expect(dialog.getByText('You’re going!')).toBeVisible();
  await dialog.getByRole('link', { name: 'View my bookings' }).click();

  await page.getByRole('button', { name: `Cancel booking for ${eventName}` }).click();
  await page.getByRole('button', { name: 'Yes, cancel' }).click();
  await expect(page.getByText('The seats are back on sale.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: `Cancel booking for ${eventName}` })).toHaveCount(
    0,
  );

  await page.getByRole('link', { name: 'Events', exact: true }).click();
  await searchFor(page, 'rooftop');
  await expect(card(page, eventName)).toContainText('5 left');
});

test('sold-out events cannot be booked and admins can delete only unbooked events', async ({
  page,
}) => {
  await signIn(page, customer.email, customer.password);
  await page.getByRole('link', { name: 'Events', exact: true }).click();
  // The catalogue spans several pages, so find the event the way a visitor would.
  await searchFor(page, 'Eetha');
  await page.getByRole('link', { name: 'Eetha' }).click();
  // A film is booked by seat; this one has a hall of two.
  await page.getByRole('button', { name: 'Seat A1' }).click();
  await page.getByRole('button', { name: 'Seat A2' }).click();
  await page.getByRole('button', { name: 'Book seats' }).click();
  await pay(page);
  await expect(page.getByText('You’re going!')).toBeVisible();
  // The paid bill fills the page; Back returns to the event.
  await page.getByRole('button', { name: 'Back' }).click();
  // An event page has no search bar; the way back is to the list.
  await page.getByRole('link', { name: 'Back' }).click();
  await searchFor(page, 'Eetha');
  await expect(card(page, 'Eetha')).toContainText('Sold out');
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Sign out' }).click();

  await signInAdmin(page);
  await openAccountMenu(page);
  await page.getByRole('link', { name: 'Admin' }).click();
  // The portal opens on its overview, with the booking above already counted.
  await expect(page.getByRole('region', { name: 'Top events' })).toContainText('Eetha');
  await page
    .getByRole('navigation', { name: 'Admin sections' })
    .getByRole('link', { name: 'Events' })
    .click();
  await page.getByRole('button', { name: `Delete ${eventName}` }).click();
  await page.getByRole('button', { name: 'Delete event' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('has bookings');
  await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).last().click();

  // Sample events are on later pages of the inventory (newest first). Wait for each page to render
  // before looking, so a page that is still loading is never mistaken for one without the event.
  const unbooked = page.getByRole('button', { name: 'Delete Friday Night Stand-up' });
  await expect(page.getByText('events in total')).toBeVisible();
  for (let n = 1; n < 10 && (await unbooked.count()) === 0; n++) {
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText(`Page ${n + 1} of`)).toBeVisible();
  }
  await unbooked.click();
  await page.getByRole('button', { name: 'Delete event' }).click();
  await expect(page.getByText('Friday Night Stand-up deleted.')).toBeVisible();
});

test('a signed-in visitor stays signed in in a new tab until signing out', async ({
  context,
  page,
}) => {
  await signIn(page, customer.email, customer.password);

  // A new tab has no access token of its own: only the refresh cookie can sign it in.
  const other = await context.newPage();
  await other.goto('/bookings');
  await expect(other.getByRole('button', { name: 'Account menu' })).toBeVisible();

  await openAccountMenu(other);
  await other.getByRole('button', { name: 'Sign out' }).click();
  // The first tab hears about it.
  await expect(page.getByRole('button', { name: 'Account menu' })).toHaveCount(0);

  const third = await context.newPage();
  await third.goto('/bookings');
  await expect(third.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
