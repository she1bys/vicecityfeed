import { test, expect, type Page } from '@playwright/test';

// The Browser page without a Google engine ID: searches open on google.com.
test.describe.configure({ timeout: 60_000 });

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search Google for GTA 6' });
const win = (page: Page) => page.getByRole('region', { name: 'Browser window' });

/** Google itself is not needed: answer its search page with a stub. */
async function stubGoogle(page: Page) {
  await page.context().route(/^https:\/\/www\.google\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Google</title>' }));
}

test('Browser is a main tab that opens its own page', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Secondary' });
  await nav.getByRole('link', { name: 'Browser' }).click();
  await expect(page).toHaveURL(/\/browser\/$/);
  await expect(nav.getByRole('link', { name: 'Browser' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Browser');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/browser\/$/);
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
});

test('the browser window has rounded corners that clip what is inside', async ({ page }) => {
  await page.goto('/browser/');
  const style = await win(page).evaluate((el) => {
    const css = getComputedStyle(el);
    return { radius: parseFloat(css.borderTopLeftRadius), corners: [css.borderTopLeftRadius, css.borderTopRightRadius, css.borderBottomLeftRadius, css.borderBottomRightRadius], overflow: css.overflow };
  });
  expect(style.radius).toBeGreaterThanOrEqual(20);
  expect(new Set(style.corners).size).toBe(1);
  expect(style.overflow).toBe('hidden');
});

test('the window is the whole page: no heading block above it, and it spans the screen', async ({ page }) => {
  for (const [width, height] of [[1440, 900], [393, 852]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/browser/');
    const rect = (await win(page).boundingBox())!;
    // Edge to edge, with only a slim gutter that keeps the rounded corners in view.
    expect(rect.x, `${width}px left`).toBeLessThanOrEqual(12);
    expect(width - (rect.x + rect.width), `${width}px right`).toBeLessThanOrEqual(12);
    // It starts right under the site header: nothing sits between them.
    const header = (await page.locator('header.header-bar').boundingBox())!;
    expect(rect.y - (header.y + header.height), `${width}px gap`).toBeLessThanOrEqual(16);
    // And it reaches the bottom of the screen (above the tab bar on phones).
    expect(rect.y + rect.height, `${width}px bottom`).toBeGreaterThanOrEqual(height - (width < 768 ? 100 : 30));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  }
  await expect(page.getByText('Search the web for GTA 6, right here.')).toHaveCount(0);
  await expect(page.getByText('Google search', { exact: true })).toHaveCount(0);
  // The page still has its one title, for screen readers and search engines.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Browser');
});

test('a search is kept to GTA 6 and opens on Google; Back, Forward and Start page move through the window', async ({ page }) => {
  await stubGoogle(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  await expect(win(page).getByRole('button', { name: 'Back' })).toBeDisabled();

  // Type a search: Google opens in a new tab with "GTA 6" added.
  await box(page).fill('release date');
  const popup = page.waitForEvent('popup');
  await box(page).press('Enter');
  const google = await popup;
  await google.waitForURL(/google\.com\/search/);
  expect(new URL(google.url()).searchParams.get('q')).toBe('release date GTA 6');
  await google.close();
  await expect(win(page).getByRole('heading', { name: 'Results for “release date GTA 6” opened on Google' })).toBeVisible();
  await expect(win(page).getByRole('link', { name: /Open the results on Google/ })).toHaveAttribute('href', 'https://www.google.com/search?q=release%20date%20GTA%206');
  await expect(win(page).locator('[data-browser-tab]')).toHaveText('release date GTA 6');
  // The address can be shared.
  await expect(page).toHaveURL(/\/browser\/\?q=release%20date$/);

  // A search that already names the game is left as typed (suggested searches work the same way).
  await win(page).getByRole('button', { name: 'Start page' }).click();
  await expect(page).toHaveURL(/\/browser\/$/);
  const second = page.waitForEvent('popup');
  await win(page).getByRole('button', { name: 'Trailer 3' }).click();
  const tab = await second;
  await tab.waitForURL(/google\.com\/search/);
  expect(new URL(tab.url()).searchParams.get('q')).toBe('Trailer 3 GTA 6');
  await tab.close();

  // Back and Forward step through this window's own history, without opening tabs.
  const back = win(page).getByRole('button', { name: 'Back' });
  const forward = win(page).getByRole('button', { name: 'Forward' });
  await expect(forward).toBeDisabled();
  await back.click();
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
  await back.click();
  await expect(win(page).getByRole('heading', { name: /release date GTA 6/ })).toBeVisible();
  await expect(box(page)).toHaveValue('release date');
  await forward.click();
  await forward.click();
  await expect(win(page).getByRole('heading', { name: /Trailer 3 GTA 6/ })).toBeVisible();
  await expect(forward).toBeDisabled();
  expect(page.context().pages()).toHaveLength(1);
});

test('a shared link opens on that search, and an empty search does nothing', async ({ page }) => {
  await stubGoogle(page);
  await page.goto('/browser/?q=GTA%20VI%20map');
  await expect(win(page).getByRole('heading', { name: 'Results for “GTA VI map” opened on Google' })).toBeVisible();
  await expect(box(page)).toHaveValue('GTA VI map');
  // Opening a shared link does not open a tab by itself.
  expect(page.context().pages()).toHaveLength(1);

  await win(page).getByRole('button', { name: 'Start page' }).click();
  await box(page).fill('   ');
  await box(page).press('Enter');
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
  await expect(box(page)).toBeFocused();
  expect(page.context().pages()).toHaveLength(1);
});

test('phone: the window fits a small screen and its buttons are easy to tap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/browser/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  const small = await win(page).evaluate((el) =>
    [...el.querySelectorAll('button, a, input')]
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && (rect.height < 44 || rect.width < 44) && node.tagName !== 'INPUT';
      })
      .map((node) => node.getAttribute('aria-label') || node.textContent?.trim()),
  );
  expect(small).toEqual([]);
  // All four tabs fit in the header without scrolling sideways.
  const tabs = await page.getByRole('navigation', { name: 'Secondary' }).getByRole('link').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().right));
  expect(Math.max(...tabs)).toBeLessThanOrEqual(360);
});
