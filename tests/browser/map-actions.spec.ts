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

type Suggestion = { id: string; user_id: string; category: string; title: string; description: string; status: string; location_id: string | null; reviewed_by: string | null };
const suggestionsOf = async (page: Page) => ((await state(page)) as State & { map_suggestions: Suggestion[] }).map_suggestions;

/** Suggest a place from the panel's "Missing an ATM or shop?" box, at the middle of the view. */
async function suggest(page: Page, category: string, name: string, note = '') {
  await page.getByRole('complementary', { name: 'Map search and filters' }).getByRole('button', { name: 'Suggest a place' }).click();
  await expect(page.getByText('Tap the map where the place is')).toBeVisible();
  await page.getByRole('button', { name: 'Use the middle' }).click();
  await expect(editor(page).getByRole('heading', { name: 'Suggest a place' })).toBeVisible();
  await editor(page).getByLabel('Category').selectOption(category);
  await editor(page).getByLabel('Name').fill(name);
  if (note) await editor(page).getByLabel(/Description/).fill(note);
  await editor(page).getByRole('button', { name: 'Send suggestion' }).click();
  await expect(page.getByText('Thanks! The team will check it')).toBeVisible();
}

test('members suggest places (ATMs, shops); it waits for review, only they see it, and they can withdraw it', async ({ page, browser }) => {
  await openMap(page);
  await suggest(page, 'atm', 'ATM outside Fleeca', 'By the front door');
  await expect(card(page).getByRole('heading', { name: 'ATM outside Fleeca' })).toBeVisible();
  await expect(card(page)).toContainText('Your suggestion is waiting for the team to check it.');
  const [saved] = await suggestionsOf(page);
  expect(saved).toMatchObject({ user_id: USERS.shelbys.id, category: 'atm', title: 'ATM outside Fleeca', description: 'By the front door', status: 'pending' });
  // Not a place for everyone yet.
  expect((await state(page)).map_locations).toEqual([]);

  // Kept after a reload, in "Your suggestions" and as a dashed marker.
  await openMap(page);
  const panel = page.getByRole('complementary', { name: 'Map search and filters' });
  await expect(panel.locator('[data-suggestions]')).toContainText('Your suggestions');
  await expect(marker(page, 'Suggestion: ATM outside Fleeca')).toBeVisible();
  expect(await marker(page, 'Suggestion: ATM outside Fleeca').locator('.map-marker-dot').getAttribute('data-pending')).toBe('');

  // Another member does not see it.
  const other = await browser.newContext();
  await signIn(other, 'lucia');
  const lucia = await other.newPage();
  await lucia.setViewportSize({ width: 1440, height: 900 });
  await openMap(lucia);
  await expect(lucia.locator('.map-marker[aria-label^="Suggestion"]')).toHaveCount(0);
  await other.close();

  await panel.getByRole('button', { name: /ATM outside Fleeca/ }).click();
  await card(page).getByRole('button', { name: 'Withdraw' }).click();
  await card(page).getByRole('button', { name: 'Press again to withdraw' }).click();
  await expect(page.getByText('Suggestion withdrawn')).toBeVisible();
  await expect.poll(() => suggestionsOf(page)).toEqual([]);
});

test('staff review suggestions: approve adds the place for everyone, edit first, or reject', async ({ page, browser }) => {
  // Lucia suggests three places.
  const other = await browser.newContext();
  await signIn(other, 'lucia');
  const lucia = await other.newPage();
  await lucia.setViewportSize({ width: 1440, height: 900 });
  await openMap(lucia);
  await suggest(lucia, 'gas', 'Xero gas station');
  await suggest(lucia, 'clothes', 'Binco');
  await suggest(lucia, 'store', 'Not a real store');

  await page.request.post(`${MOCK}/__role?id=${USERS.shelbys.id}&role=admin`);
  await openMap(page);
  const panel = page.getByRole('complementary', { name: 'Map search and filters' });
  const list = panel.locator('[data-suggestions]');
  await expect(list).toContainText('Suggestions to review');
  await expect(list).toContainText('@lucia');

  // Approve as is.
  await list.getByRole('button', { name: /Xero gas station/ }).click();
  await expect(card(page)).toContainText('suggested by @lucia');
  await card(page).getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Approved and added to the map')).toBeVisible();
  await expect(card(page).getByRole('heading', { name: 'Xero gas station' })).toBeVisible();
  await expect(card(page)).toContainText('Added by the Vice City Feed team.');

  // Edit first, then approve.
  await list.getByRole('button', { name: /Binco/ }).click();
  await card(page).getByRole('button', { name: 'Edit first' }).click();
  await expect(editor(page).getByRole('heading', { name: 'Check this suggestion' })).toBeVisible();
  await editor(page).getByLabel('Name').fill('Binco, Little Cuba');
  await editor(page).getByRole('button', { name: 'Approve and add' }).click();
  await expect(card(page).getByRole('heading', { name: 'Binco, Little Cuba' })).toBeVisible();

  // Reject.
  await list.getByRole('button', { name: /Not a real store/ }).click();
  await card(page).getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('Suggestion rejected')).toBeVisible();
  await expect(panel.locator('[data-suggestions]')).toHaveCount(0);

  const places = (await state(page)).map_locations.map((place) => [place.category, place.title]);
  expect(places.sort()).toEqual([['clothes', 'Binco, Little Cuba'], ['gas', 'Xero gas station']]);
  const reviewed = await suggestionsOf(page);
  expect(reviewed.map((item) => [item.title, item.status, item.reviewed_by]).sort()).toEqual([
    ['Binco', 'approved', USERS.shelbys.id],
    ['Not a real store', 'rejected', USERS.shelbys.id],
    ['Xero gas station', 'approved', USERS.shelbys.id],
  ]);
  expect(reviewed.filter((item) => item.status === 'approved').every((item) => item.location_id)).toBe(true);

  // Lucia now sees the approved places, and her suggestions are gone from her list.
  await openMap(lucia);
  await expect(marker(lucia, 'Xero gas station')).toBeVisible();
  await expect(marker(lucia, 'Binco, Little Cuba')).toBeVisible();
  await expect(lucia.locator('.map-marker[aria-label^="Suggestion"]')).toHaveCount(0);
  await other.close();
});
