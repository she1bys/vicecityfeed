import { test, expect, type BrowserContext, type Page } from '@playwright/test';

// The Map page signed in, against the in-memory Supabase stand-in
// (tests/mock-supabase/server.mjs). The real server actions run.
const MOCK = 'http://127.0.0.1:54321';
const USERS = {
  shelbys: { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'shelbys@example.com' },
  lucia: { id: 'bbbbbbbb-0000-4000-8000-000000000002', email: 'lucia@example.com' },
};

type State = {
  map_found: { user_id: string; location_key: string }[];
  map_pins: { id: string; user_id: string; title: string; note: string; x: number; y: number }[];
  map_locations: { id: string; category: string; title: string; description: string; x: number; y: number }[];
};

test.describe.configure({ mode: 'serial', timeout: 90_000 });

async function signIn(context: BrowserContext, user: keyof typeof USERS) {
  const { id, email } = USERS[user];
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 86_400;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  const session = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: exp,
    refresh_token: 'refresh',
    user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() },
  };
  await context.addCookies([{ name: 'sb-127-auth-token', value: `base64-${b64(session)}`, domain: '127.0.0.1', path: '/', sameSite: 'Lax' }]);
}

const state = async (page: Page): Promise<State> => (await page.request.get(`${MOCK}/__state`)).json();
const marker = (page: Page, name: string) => page.locator(`.map-marker[aria-label="${name}"]`);
const card = (page: Page) => page.locator('[data-place-card]');
const editor = (page: Page) => page.locator('[data-place-editor]');

async function openMap(page: Page, path = '/map/') {
  await page.goto(path);
  await expect(marker(page, 'Vice City').or(marker(page, 'Vice City (found)'))).toBeVisible({ timeout: 20_000 });
}

test.beforeEach(async ({ context, page }) => {
  await page.request.post(`${MOCK}/__reset`);
  await signIn(context, 'shelbys');
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('mark as found: the progress tracker counts it, it is saved to the account, and "hide found" hides it', async ({ page }) => {
  await openMap(page, '/map/?loc=rs-vice-city');
  const tracker = page.getByRole('region', { name: 'Progress tracker' }).first();
  await expect(tracker).toContainText('0 of 31 places found');
  await card(page).getByRole('button', { name: 'Mark as found' }).click();
  await expect(card(page).getByRole('button', { name: 'Found' })).toHaveAttribute('aria-pressed', 'true');
  await expect(tracker).toContainText('1 of 31 places found');
  await expect.poll(async () => (await state(page)).map_found).toEqual([expect.objectContaining({ user_id: USERS.shelbys.id, location_key: 'rs-vice-city' })]);
  await expect(page.getByRole('complementary', { name: 'Map search and filters' }).getByRole('button', { name: /Towns/ })).toContainText('1/18');

  // Saved: still found after a reload, and can be hidden.
  await openMap(page);
  await expect(marker(page, 'Vice City (found)')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Hide places I’ve found' }).check();
  await expect(marker(page, 'Vice City (found)')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Hide places I’ve found' }).uncheck();

  await marker(page, 'Vice City (found)').click();
  await card(page).getByRole('button', { name: 'Found' }).click();
  await expect(card(page).getByRole('button', { name: 'Mark as found' })).toBeVisible();
  await expect.poll(async () => (await state(page)).map_found).toEqual([]);
});

test('pins: drop one on the map, name it, edit it and delete it; only you see it', async ({ page, browser }) => {
  await openMap(page);
  await page.getByRole('button', { name: 'Add a pin' }).click();
  await expect(page.getByText('Tap the map where your pin goes')).toBeVisible();
  // Clicking the map places it there.
  const box = (await page.locator('.map-canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.3);
  await expect(editor(page).getByRole('heading', { name: 'New pin' })).toBeVisible();
  await editor(page).getByLabel('Name').fill('Stash spot');
  await editor(page).getByLabel(/Note/).fill('Under the pier');
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Pin added')).toBeVisible();
  await expect(card(page).getByRole('heading', { name: 'Stash spot' })).toBeVisible();
  await expect(card(page)).toContainText('Only you can see your pins.');
  const [saved] = (await state(page)).map_pins;
  expect(saved).toMatchObject({ user_id: USERS.shelbys.id, title: 'Stash spot', note: 'Under the pier' });
  expect(saved.x).toBeGreaterThan(0);
  expect(saved.x).toBeLessThan(1);

  // Edit it.
  await card(page).getByRole('button', { name: 'Edit' }).click();
  await editor(page).getByLabel('Name').fill('Boat stash');
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await expect(card(page).getByRole('heading', { name: 'Boat stash' })).toBeVisible();
  await expect.poll(async () => (await state(page)).map_pins.map((pin) => pin.title)).toEqual(['Boat stash']);

  // Kept after a reload; another member does not see it.
  await openMap(page);
  await expect(marker(page, 'Your pin: Boat stash')).toBeVisible();
  const other = await browser.newContext();
  await signIn(other, 'lucia');
  const lucia = await other.newPage();
  await lucia.setViewportSize({ width: 1440, height: 900 });
  await openMap(lucia);
  await expect(lucia.locator('.map-marker[aria-label^="Your pin"]')).toHaveCount(0);
  await other.close();

  // "Use the middle" (keyboard friendly), then cancel.
  await page.getByRole('button', { name: 'Add a pin' }).click();
  await page.getByRole('button', { name: 'Use the middle' }).click();
  await expect(editor(page).getByLabel('Name')).toBeFocused();
  await editor(page).getByRole('button', { name: 'Cancel' }).first().click();
  await expect(editor(page)).toHaveCount(0);

  // Delete asks for a second press.
  await marker(page, 'Your pin: Boat stash').click();
  await card(page).getByRole('button', { name: 'Delete' }).click();
  await card(page).getByRole('button', { name: 'Press again to delete' }).click();
  await expect(page.getByText('Pin deleted')).toBeVisible();
  await expect.poll(async () => (await state(page)).map_pins).toEqual([]);
});

test('staff add places for everyone (members cannot); everyone then sees them', async ({ page, browser }) => {
  await openMap(page);
  await expect(page.getByRole('button', { name: 'Add a place for everyone' })).toHaveCount(0);
  await page.request.post(`${MOCK}/__role?id=${USERS.shelbys.id}&role=admin`);
  await openMap(page);
  await page.getByRole('button', { name: 'Add a place for everyone' }).click();
  await page.getByRole('button', { name: 'Use the middle' }).click();
  await expect(editor(page).getByRole('heading', { name: 'New place for everyone' })).toBeVisible();
  await editor(page).getByLabel('Category').selectOption('atm');
  await editor(page).getByLabel('Name').fill('Fleeca ATM');
  await editor(page).getByLabel(/Description/).fill('Outside the bank.');
  await editor(page).getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Place added for everyone')).toBeVisible();
  await expect(card(page).getByRole('heading', { name: 'Fleeca ATM' })).toBeVisible();
  await expect(card(page)).toContainText('Added by the Vice City Feed team.');
  const [place] = (await state(page)).map_locations;
  expect(place).toMatchObject({ category: 'atm', title: 'Fleeca ATM', description: 'Outside the bank.' });
  const panel = page.getByRole('complementary', { name: 'Map search and filters' });
  await expect(panel.getByRole('heading', { name: 'Points of interest' })).toBeVisible();

  // Another member sees it, and can track it, but cannot edit it.
  const other = await browser.newContext();
  await signIn(other, 'lucia');
  const lucia = await other.newPage();
  await lucia.setViewportSize({ width: 1440, height: 900 });
  await openMap(lucia, `/map/?loc=${place.id}`);
  await expect(card(lucia).getByRole('heading', { name: 'Fleeca ATM' })).toBeVisible();
  await expect(card(lucia).getByRole('button', { name: 'Mark as found' })).toBeVisible();
  await expect(card(lucia).getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await other.close();

  // Staff can delete it; official places cannot be edited.
  await card(page).getByRole('button', { name: 'Delete' }).click();
  await card(page).getByRole('button', { name: 'Press again to delete' }).click();
  await expect(page.getByText('Place deleted')).toBeVisible();
  await expect.poll(async () => (await state(page)).map_locations).toEqual([]);
  await marker(page, 'Vice City').click();
  await expect(card(page).getByRole('button', { name: 'Edit' })).toHaveCount(0);
});
