import { test, expect, type Page } from '@playwright/test';

// The Browser page with a Google engine ID set (this build sets
// NEXT_PUBLIC_GOOGLE_CSE_ID=test-engine): results show inside the window.
// Google's script is replaced by a small stand-in with the same interface.
test.describe.configure({ timeout: 60_000 });

const box = (page: Page) => page.getByRole('searchbox', { name: 'Search Google for GTA 6' });
const win = (page: Page) => page.getByRole('region', { name: 'Browser window' });

const FAKE_GOOGLE = `
  (() => {
    const boxes = {};
    window.google = { search: { cse: { element: {
      render(options) {
        boxes[options.gname] = options;
        window.__rendered = (window.__rendered || 0) + 1;
      },
      getElement(gname) {
        const options = boxes[gname];
        if (!options) return null;
        return { execute(query) {
          const target = options.attributes.linkTarget;
          document.getElementById(options.div).innerHTML =
            '<div class="gsc-control-cse"><a class="gs-title" target="' + target + '" href="https://example.com/result">Result for ' + query + '</a></div>';
        } };
      },
    } } } };
    window.__gcse.initializationCallback();
  })();
`;

test('with an engine ID, Google results show inside the window, kept to GTA 6', async ({ page }) => {
  const scripts: string[] = [];
  await page.route(/^https:\/\/cse\.google\.com\/cse\.js/, (route) => {
    scripts.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_GOOGLE });
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  // Google's script is not loaded until someone searches.
  await page.waitForTimeout(500);
  expect(scripts).toEqual([]);

  await box(page).fill('trailer 3');
  await box(page).press('Enter');
  const result = win(page).getByRole('link', { name: 'Result for trailer 3 GTA 6' });
  await expect(result).toBeVisible();
  // Results open in a new tab; nothing else opened.
  await expect(result).toHaveAttribute('target', '_blank');
  expect(page.context().pages()).toHaveLength(1);
  expect(scripts).toHaveLength(1);
  expect(new URL(scripts[0]).searchParams.get('cx')).toBe('test-engine');
  await expect(page).toHaveURL(/\/browser\/\?q=trailer%203$/);

  // Another search reuses the same results box and script.
  await win(page).getByRole('button', { name: 'Start page' }).click();
  await win(page).getByRole('button', { name: 'PC version' }).click();
  await expect(win(page).getByRole('link', { name: 'Result for PC version GTA 6' })).toBeVisible();
  await win(page).getByRole('button', { name: 'Back' }).click();
  await win(page).getByRole('button', { name: 'Back' }).click();
  await expect(win(page).getByRole('link', { name: 'Result for trailer 3 GTA 6' })).toBeVisible();
  expect(scripts).toHaveLength(1);
});

test('if Google is blocked, the window says so and links to the same search on Google', async ({ page }) => {
  await page.route(/^https:\/\/cse\.google\.com\//, (route) => route.abort());
  await page.goto('/browser/?q=map');
  await expect(win(page).getByRole('alert')).toContainText("Google's results could not load here");
  await expect(win(page).getByRole('link', { name: /Open on Google/ })).toHaveAttribute('href', 'https://www.google.com/search?q=map%20GTA%206');
});
