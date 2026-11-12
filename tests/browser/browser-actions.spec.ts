import { test, expect, type Page } from '@playwright/test';

// The Browser page with the Google engine turned off (this build sets
// NEXT_PUBLIC_GOOGLE_CSE_ID=off): searches open on google.com in a new tab.
test.describe.configure({ timeout: 60_000 });

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search Google for GTA 6' });
const win = (page: Page) => page.getByRole('region', { name: 'Browser window' });

/** Google itself is not needed: answer its search page with a stub. */
async function stubGoogle(page: Page) {
  await page.context().route(/^https:\/\/www\.google\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title>' }));
}

test('with the engine off, a search opens on Google in a new tab, kept to GTA 6', async ({ page }) => {
  await stubGoogle(page);
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('cse.google.com')) scripts.push(request.url());
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });

  await box(page).fill('release date');
  const popup = page.waitForEvent('popup');
  await box(page).press('Enter');
  const google = await popup;
  await google.waitForURL(/google\.com\/search/);
  expect(new URL(google.url()).searchParams.get('q')).toBe('release date GTA 6');
  await google.close();
  await expect(win(page).getByRole('heading', { name: 'Results for “release date GTA 6” opened on Google' })).toBeVisible();
  await expect(win(page).getByRole('link', { name: /Open the results on Google/ })).toHaveAttribute('href', 'https://www.google.com/search?q=release%20date%20GTA%206');
  await expect(page).toHaveURL(/\/browser\/\?q=release%20date$/);

  // Back and Forward move through the window without opening more tabs.
  await win(page).getByRole('button', { name: 'Back' }).click();
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
  await win(page).getByRole('button', { name: 'Forward' }).click();
  await expect(win(page).getByRole('heading', { name: /release date GTA 6/ })).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
  // Google's in-page script is never loaded in this mode.
  expect(scripts).toEqual([]);
});

test('with the engine off, a shared link shows its search without opening a tab by itself', async ({ page }) => {
  await stubGoogle(page);
  await page.goto('/browser/?q=GTA%20VI%20map');
  await expect(win(page).getByRole('heading', { name: 'Results for “GTA VI map” opened on Google' })).toBeVisible();
  await expect(box(page)).toHaveValue('GTA VI map');
  expect(page.context().pages()).toHaveLength(1);
});
