import { test, expect, type Page } from '@playwright/test';

// The Map page, signed out (Supabase unreachable: the official places only).
const slow = { timeout: 20_000 };
const marker = (page: Page, name: string) => page.locator(`.map-marker[aria-label="${name}"]`);
const card = (page: Page) => page.locator('[data-place-card]');

async function openMap(page: Page, path = '/map/') {
  await page.goto(path);
  await expect(marker(page, 'Vice City')).toBeVisible(slow);
}

async function violations(page: Page) {
  await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
  return page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (context: Document) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> } }).axe;
    const result = await axe.run(document);
    return result.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('the Map opens docked: Map tab selected, slim header, the map fills the screen with Rockstar tiles', async ({ page }) => {
  await openMap(page);
  const nav = page.getByRole('navigation', { name: 'Secondary' });
  await expect(nav.getByRole('link', { name: 'Map', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('GTA 6 map of Leonida');
  const box = await page.locator('[data-map-window]').boundingBox();
  expect(box!.y).toBeLessThan(140);
  expect(box!.y + box!.height).toBeLessThanOrEqual(900);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(1);
  // Tiles come from our own files, not another site.
  const tile = page.locator('.leaflet-tile-loaded').first();
  await expect(tile).toBeVisible(slow);
  expect(await tile.getAttribute('src')).toMatch(/^\/map\/tiles\/\d\/\d+\/\d+\.webp$/);
  await expect(page.getByText('Map © Rockstar Games')).toBeVisible();
  // Official places, with the categories and counts in the panel.
  await expect(page.locator('.map-marker')).not.toHaveCount(0);
  const panel = page.getByRole('complementary', { name: 'Map search and filters' });
  await expect(panel.getByRole('button', { name: /Towns/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: 'Progress tracker' }).first()).toBeVisible();
});

test('picking a place opens its card with a link to it; the link opens the map on that place', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openMap(page);
  await marker(page, 'Vice City').click();
  await expect(card(page).getByRole('heading', { name: 'Vice City' })).toBeVisible();
  await expect(card(page).getByRole('link', { name: 'Sign in to track it' })).toHaveAttribute('href', '/login/?next=/map/');
  await expect(page).toHaveURL(/\/map\/\?loc=rs-vice-city$/);
  await expect(marker(page, 'Vice City')).toHaveAttribute('aria-pressed', 'true');
  await card(page).getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/map\/\?loc=rs-vice-city$/);
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/map\/$/);

  await openMap(page, '/map/?loc=rs-vcia');
  await expect(card(page).getByRole('heading', { name: 'VCIA' })).toBeVisible();
  await expect(marker(page, 'VCIA')).toHaveAttribute('aria-pressed', 'true');
});

test('search finds places by name or description; categories hide and show, and are remembered', async ({ page }) => {
  await openMap(page);
  const panel = page.getByRole('complementary', { name: 'Map search and filters' });
  await expect(panel.getByRole('searchbox', { name: 'Search the map', exact: true })).toBeVisible();
  // "airport" is in VCIA's description, and in Breakwater Quarry's ("west of the airport").
  await panel.getByRole('searchbox').fill('airport');
  await expect(panel.getByRole('heading', { name: '2 places' })).toBeVisible();
  await panel.getByRole('searchbox').fill('quarry airport');
  await expect(panel.getByRole('heading', { name: '1 place' })).toBeVisible();
  await panel.getByRole('searchbox').fill('airport');
  await panel.getByRole('button', { name: /VCIA/ }).click();
  await expect(card(page).getByRole('heading', { name: 'VCIA' })).toBeVisible();
  await panel.getByRole('button', { name: 'Clear search' }).click();
  await page.keyboard.press('Escape');

  const nature = panel.getByRole('button', { name: /Nature/ });
  await nature.click();
  await expect(nature).toHaveAttribute('aria-pressed', 'false');
  await expect(marker(page, 'Lake Leonida')).toHaveCount(0);
  await expect(marker(page, 'Vice City')).toHaveCount(1);
  await page.reload();
  await expect(marker(page, 'Vice City')).toBeVisible(slow);
  await expect(marker(page, 'Lake Leonida')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Hide all' }).click();
  await expect(page.locator('.map-marker')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Show all' }).click();
  await expect(marker(page, 'Lake Leonida')).toHaveCount(1);
});

test('close-up places (venues in Vice City) show once zoomed in; zoom buttons and keyboard work', async ({ page }) => {
  await openMap(page);
  await expect(marker(page, 'Sahara Arena')).toBeHidden();
  for (let i = 0; i < 4; i += 1) {
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.waitForTimeout(350);
  }
  // Markers are buttons: Enter opens the card.
  await marker(page, 'Vice City').focus();
  await page.keyboard.press('Enter');
  await expect(card(page).getByRole('heading', { name: 'Vice City' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.map-canvas').focus();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await page.keyboard.press(key);
  await expect(marker(page, 'Sahara Arena')).toBeAttached();
  expect(await page.locator('.map-canvas').evaluate((el) => el.hasAttribute('data-close'))).toBe(true);
});

test('signed out: Add a pin asks you to sign in; the panel can be folded away', async ({ page }) => {
  await openMap(page);
  await page.getByRole('button', { name: 'Add a pin' }).click();
  const prompt = page.getByRole('region', { name: 'Sign in to add pins' });
  await expect(prompt).toBeVisible();
  await expect(prompt.getByRole('link', { name: 'Join' })).toHaveAttribute('href', '/signup/');
  await expect(prompt.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login/?next=/map/');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Sign in to add pins' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Add a place for everyone' })).toHaveCount(0);
  // Suggesting a place also needs an account.
  await page.getByRole('button', { name: 'Suggest a place' }).first().click();
  await expect(page.getByRole('region', { name: 'Sign in to suggest places' })).toBeVisible();
  await page.keyboard.press('Escape');

  const fold = page.getByRole('button', { name: 'Hide the panel' });
  await fold.click();
  await expect(page.getByRole('complementary', { name: 'Map search and filters' })).toBeHidden();
  await page.getByRole('button', { name: 'Show the panel' }).click();
  await expect(page.getByRole('complementary', { name: 'Map search and filters' })).toBeVisible();
});

test('phone: the map fills the screen above the tab bar, filters open as a sheet, five tabs fit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openMap(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  await page.getByRole('button', { name: 'Search & filters' }).click();
  const sheet = page.getByRole('dialog', { name: 'Map search and filters' });
  await expect(sheet).toHaveAttribute('data-state', 'open');
  await expect(sheet.getByRole('heading', { name: 'Leonida map' })).toBeVisible();
  await sheet.getByRole('searchbox').fill('key lento');
  await sheet.getByRole('button', { name: /Key Lento/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(card(page).getByRole('heading', { name: 'Key Lento' })).toBeVisible();
  // Buttons on the map are big enough to tap.
  const small = await page.locator('[data-map-window]').evaluate((el) =>
    [...el.querySelectorAll('button, a')]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && (rect.height < 44 || rect.width < 44);
      })
      .map((node) => node.getAttribute('aria-label') || node.textContent?.trim()),
  );
  expect(small).toEqual([]);

  await page.setViewportSize({ width: 320, height: 640 });
  const right = await page.getByRole('navigation', { name: 'Secondary' }).getByRole('link').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().right));
  expect(right).toHaveLength(5);
  expect(Math.max(...right)).toBeLessThanOrEqual(320);
});

test('no accessibility problems: desktop with a card open, phone with the sheet open', async ({ page }) => {
  await openMap(page, '/map/?loc=rs-vice-city');
  await expect(card(page)).toBeVisible();
  expect(await violations(page)).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await openMap(page);
  await page.getByRole('button', { name: 'Search & filters' }).click();
  await expect(page.getByRole('dialog', { name: 'Map search and filters' })).toHaveAttribute('data-state', 'open');
  expect(await violations(page)).toEqual([]);
});
