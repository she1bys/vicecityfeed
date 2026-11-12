import { test, expect, type Page } from '@playwright/test';
import { GOOGLE_CSE_ID } from '../../lib/browser-search';

// The Browser page as the site ships it: Google's results show inside the
// window (the engine ID is in lib/browser-search.ts). Google's script is
// replaced by a small stand-in with the same interface, so these tests do
// not depend on Google or the network.
test.describe.configure({ timeout: 60_000 });

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search Google for GTA 6' });
const win = (page: Page) => page.getByRole('region', { name: 'Browser window' });

const FAKE_GOOGLE = `
  (() => {
    const boxes = {};
    window.google = { search: { cse: { element: {
      render(options) {
        boxes[options.gname] = options;
      },
      getElement(gname) {
        const options = boxes[gname];
        if (!options) return null;
        return { execute(query) {
          const target = options.attributes.linkTarget;
          document.getElementById(options.div).innerHTML =
            '<div class="gsc-control-cse" data-overlay="' + options.attributes.overlayResults + '"><a class="gs-title" target="' + target + '" href="https://example.com/result">Result for ' + query + '</a></div>';
        } };
      },
    } } } };
    window.__gcse.initializationCallback();
  })();
`;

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

test('Google results show inside the window, kept to GTA 6; Back, Forward and Start page move through it', async ({ page }) => {
  const scripts: string[] = [];
  await page.route(/^https:\/\/cse\.google\.com\/cse\.js/, (route) => {
    scripts.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_GOOGLE });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  await expect(win(page).getByRole('button', { name: 'Back' })).toBeDisabled();
  // Google's script is not loaded until someone searches.
  await page.waitForTimeout(500);
  expect(scripts).toEqual([]);

  // Type a search: the results appear in the window, with "GTA 6" added.
  await box(page).fill('trailer 3');
  await box(page).press('Enter');
  const result = win(page).getByRole('link', { name: 'Result for trailer 3 GTA 6' });
  await expect(result).toBeVisible();
  // Results open in a new tab; searching itself opened nothing.
  await expect(result).toHaveAttribute('target', '_blank');
  expect(page.context().pages()).toHaveLength(1);
  // Results stay in the window: Google is told not to use its pop-up overlay.
  await expect(win(page).locator('.gsc-control-cse')).toHaveAttribute('data-overlay', 'false');
  // The site's own Google engine is the one asked.
  expect(scripts).toHaveLength(1);
  expect(GOOGLE_CSE_ID).toBe('435b9f244c4c1450b');
  expect(new URL(scripts[0]).searchParams.get('cx')).toBe(GOOGLE_CSE_ID);
  await expect(win(page).locator('[data-browser-tab]')).toHaveText('trailer 3 GTA 6');
  // The address can be shared.
  await expect(page).toHaveURL(/\/browser\/\?q=trailer%203$/);

  // A suggested search, from the start page.
  await win(page).getByRole('button', { name: 'Start page' }).click();
  await expect(page).toHaveURL(/\/browser\/$/);
  await win(page).getByRole('button', { name: 'PC version' }).click();
  await expect(win(page).getByRole('link', { name: 'Result for PC version GTA 6' })).toBeVisible();

  // Back and Forward step through this window's own history.
  const back = win(page).getByRole('button', { name: 'Back' });
  const forward = win(page).getByRole('button', { name: 'Forward' });
  await expect(forward).toBeDisabled();
  await back.click();
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
  await back.click();
  await expect(result).toBeVisible();
  await expect(box(page)).toHaveValue('trailer 3');
  await forward.click();
  await forward.click();
  await expect(win(page).getByRole('link', { name: 'Result for PC version GTA 6' })).toBeVisible();
  await expect(forward).toBeDisabled();
  // One script load served every search.
  expect(scripts).toHaveLength(1);
});

test('a shared link opens on that search, and an empty search does nothing', async ({ page }) => {
  await page.route(/^https:\/\/cse\.google\.com\/cse\.js/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_GOOGLE }));
  await page.goto('/browser/?q=GTA%20VI%20map');
  // A search that already names the game is left as typed.
  await expect(win(page).getByRole('link', { name: 'Result for GTA VI map' })).toBeVisible();
  await expect(box(page)).toHaveValue('GTA VI map');

  await win(page).getByRole('button', { name: 'Start page' }).click();
  await box(page).fill('   ');
  await box(page).press('Enter');
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
  await expect(box(page)).toBeFocused();
});

test('if Google is blocked, the window says so and links to the same search on Google', async ({ page }) => {
  await page.route(/^https:\/\/cse\.google\.com\//, (route) => route.abort());
  await page.goto('/browser/?q=map');
  await expect(win(page).getByRole('alert')).toContainText("Google's results could not load here");
  await expect(win(page).getByRole('link', { name: /Open on Google/ })).toHaveAttribute('href', 'https://www.google.com/search?q=map%20GTA%206');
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
