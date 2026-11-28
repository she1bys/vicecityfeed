import { test, expect } from '@playwright/test';

// The loading screen shows only for slow page changes (art, a Leonida tip, a spinner).
test.describe.configure({ timeout: 60_000 });

test('a slow page change shows the loading screen with a tip, and it goes once the page is in', async ({ page }) => {
  await page.goto('/the-map/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  // Hold Snapmatic's page data for a while, so the change is slow.
  await page.route(/\/social\/\?_rsc=/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.continue();
  });
  await page.getByRole('navigation', { name: 'Secondary' }).getByRole('link', { name: 'Snapmatic' }).click();
  const screen = page.locator('[data-loading-screen]');
  await expect(screen).toHaveAttribute('data-state', 'open', { timeout: 2000 });
  await expect(screen.getByText('Leonida tip')).toBeVisible();
  await expect(screen.getByText('Loading')).toBeVisible();
  await expect(screen.locator('img')).toHaveAttribute('alt', /official Grand Theft Auto VI artwork/);
  await expect(page).toHaveURL(/\/social\/$/, { timeout: 20_000 });
  await expect(screen).toHaveCount(0, { timeout: 5000 });
});

test('a quick page change never shows the loading screen', async ({ page }) => {
  await page.goto('/the-map/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  let seen = false;
  await page.exposeFunction('loadingSeen', () => (seen = true));
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector('[data-loading-screen]')) (window as unknown as { loadingSeen: () => void }).loadingSeen();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole('navigation', { name: 'Secondary' }).getByRole('link', { name: 'Album' }).click();
  await expect(page).toHaveURL(/\/album\/$/, { timeout: 20_000 });
  await page.waitForTimeout(800);
  expect(seen).toBe(false);
});
