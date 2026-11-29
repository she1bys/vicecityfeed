import { test, expect, type BrowserContext, type Page } from '@playwright/test';

// Reputation and achievement pop-ups, signed in, against the in-memory
// Supabase stand-in (tests/mock-supabase/server.mjs).
const MOCK = 'http://127.0.0.1:54321';
const SHELBYS = { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'shelbys@example.com' };
const SEEN_KEY = `vcf-achievements:${SHELBYS.id}`;
// Real towns from Rockstar's map (not Vice City, which a test marks itself).
const TOWNS = ['port-gellhorn', 'ambrosia', 'belville', 'millport', 'waning-sands', 'bonanza', 'grayson', 'capri', 'grassrivers', 'hamlet', 'watson-bay', 'key-lento', 'southwind', 'downtown', 'little-cuba', 'vice-beach', 'washington-beach'];

test.describe.configure({ mode: 'serial', timeout: 90_000 });

async function signIn(context: BrowserContext) {
  const { id, email } = SHELBYS;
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

/** What this browser has "already celebrated" (set before the page loads). */
async function seen(page: Page, value: { badges: string[]; level: number }) {
  await page.addInitScript(([key, json]) => {
    if (!window.sessionStorage.getItem('vcf-test-seeded')) {
      window.localStorage.setItem(key, json);
      window.sessionStorage.setItem('vcf-test-seeded', '1');
    }
  }, [SEEN_KEY, JSON.stringify(value)] as const);
}

async function found(page: Page, keys: string[]) {
  await page.request.post(`${MOCK}/__insert`, {
    data: { table: 'map_found', rows: keys.map((key) => ({ user_id: SHELBYS.id, location_key: `rs-${key}` })) },
  });
}

const banner = (page: Page) => page.locator('[data-achievement]');

test.beforeEach(async ({ context, page }) => {
  await page.request.post(`${MOCK}/__reset`);
  await signIn(context);
  await page.setViewportSize({ width: 1280, height: 800 });
});

test('the profile shows level, rep and badges, earned and still to earn', async ({ page }) => {
  // Marking a place found refreshes your (cached) profile.
  await found(page, TOWNS.slice(0, 3));
  await page.goto('/map/?loc=rs-vice-city');
  await page.locator('[data-place-card]').getByRole('button', { name: 'Mark as found' }).click({ timeout: 20_000 });
  await expect(page.locator('[data-place-card]').getByRole('button', { name: 'Found' })).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`${MOCK}/__state`)).json()).map_found.length).toBe(4);
  await page.goto('/u/shelbys/');
  await expect(page.locator('h1')).toHaveCount(1);
  const card = page.locator('[data-reputation]');
  await expect(card.getByRole('heading', { level: 2, name: 'Reputation' })).toBeVisible({ timeout: 20_000 });
  // 1 post (10) + 4 places (12) = 22 rep: level 1, 28 to level 2.
  await expect(card).toContainText('Level 1');
  await expect(card).toContainText('Tourist');
  await expect(card).toContainText('22');
  await expect(card).toContainText('28 rep to level 2');
  await expect(card.getByRole('progressbar', { name: 'Progress to level 2' })).toHaveAttribute('aria-valuenow', '22');
  await expect(card.locator('[data-badge="first-post"]')).toHaveAttribute('data-earned', 'true');
  await expect(card.locator('[data-badge="found-10"]')).toHaveAttribute('data-earned', 'false');
  await expect(card.locator('[data-badge="found-10"]')).toContainText('4 / 10');
  await expect(card.locator('[data-badge="all-towns"]')).toContainText('4 / 18');
  await expect(card).toContainText('1 of 9 earned');
});

test('on a new device, badges you already had are not announced', async ({ page }) => {
  await page.goto('/social/');
  await expect.poll(() => page.evaluate((key) => window.localStorage.getItem(key), SEEN_KEY), { timeout: 20_000 }).toBe(
    JSON.stringify({ badges: ['first-post'], level: 1 }),
  );
  await expect(banner(page)).toHaveCount(0);
});

test('a badge earned since you last looked pops up once, and closes', async ({ page }) => {
  await seen(page, { badges: [], level: 1 });
  await page.goto('/social/');
  const status = page.getByRole('status').filter({ has: banner(page) });
  await expect(status).toContainText('Badge earned', { timeout: 20_000 });
  await expect(status).toContainText('First words');
  await expect(status.getByRole('link', { name: 'See your badges' })).toHaveAttribute('href', '/u/shelbys/#profile-reputation');
  await status.getByRole('button', { name: 'Close' }).click();
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(banner(page)).toHaveCount(0);
});

test('marking your 10th place found earns Explorer straight away, and the 20th a new level', async ({ page }) => {
  await found(page, TOWNS.slice(0, 9));
  await seen(page, { badges: ['first-post'], level: 1 });
  await page.goto('/map/?loc=rs-vice-city');
  const card = page.locator('[data-place-card]');
  await card.getByRole('button', { name: 'Mark as found' }).click({ timeout: 20_000 });
  await expect(banner(page)).toHaveAttribute('data-achievement', 'found-10', { timeout: 15_000 });
  await expect(banner(page)).toContainText('Explorer');
  // It closes by itself.
  await expect(banner(page)).toHaveCount(0, { timeout: 12_000 });

  // 10 more: 1 post + 20 places = 70 rep, level 2.
  await found(page, ['vcia', 'mile-zero', 'fleeca-field', 'ocean-beach', 'a', 'b', 'c', 'd', 'e']);
  await page.goto('/map/?loc=rs-hamlet');
  await page.locator('[data-place-card]').getByRole('button', { name: 'Mark as found' }).click({ timeout: 20_000 });
  await expect(banner(page)).toHaveAttribute('data-achievement', 'level-2', { timeout: 15_000 });
  await expect(banner(page)).toContainText('Level up');
  await expect(banner(page)).toContainText("You're now a Local.");
});

test('the pop-up fits a 320px phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seen(page, { badges: [], level: 1 });
  await page.goto('/social/');
  await expect(banner(page)).toBeVisible({ timeout: 20_000 });
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
  const close = await banner(page).getByRole('button', { name: 'Close' }).boundingBox();
  expect(Math.round(close?.width ?? 0)).toBeGreaterThanOrEqual(44);
});

test('a new post that takes you to the next level pops up straight away', async ({ page }) => {
  // 1 post (10) + 13 places (39) = 49 rep; one more post makes 59: level 2.
  await found(page, TOWNS.slice(0, 13));
  await seen(page, { badges: ['first-post', 'found-10'], level: 1 });
  await page.goto('/social/');
  const box = page.locator('#compose').getByRole('textbox', { name: 'Write a post' });
  await box.fill('Level up incoming', { timeout: 20_000 });
  await page.locator('#compose').getByRole('button', { name: 'Post', exact: true }).click();
  await expect(banner(page)).toHaveAttribute('data-achievement', 'level-2', { timeout: 15_000 });
});

test('the home page shows your map progress and level', async ({ page }) => {
  await found(page, TOWNS.slice(0, 4));
  await page.goto('/');
  const progress = page.getByRole('region', { name: 'Your progress' });
  await expect(progress).toBeVisible({ timeout: 20_000 });
  const map = progress.locator('[data-progress-map]');
  await expect(map).toContainText('4');
  await expect(map).toContainText('of 31 places found');
  await expect(map.getByRole('progressbar', { name: 'Places found on the Map' })).toHaveAttribute('aria-valuenow', '4');
  await expect(map).toHaveAttribute('href', '/map/');
  // 1 post (10) + 4 places (12) = 22 rep.
  const level = progress.locator('[data-progress-level]');
  await expect(level).toContainText('Level 1');
  await expect(level).toContainText('22 rep · 28 to level 2');
  await expect(level).toHaveAttribute('href', '/u/shelbys/#profile-reputation');
  await expect(page.getByRole('region', { name: 'Make your mark' })).toHaveCount(0);
});
