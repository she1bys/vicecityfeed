import { test, expect } from '@playwright/test';

// The home page's game-style sections (step 5), with Supabase unreachable.
test.describe.configure({ timeout: 60_000 });

test('the opening scene fades in, then tilts slowly (and keeps still for reduced motion)', async ({ page }) => {
  await page.goto('/');
  const art = page.locator('.leonida-hero-art');
  await expect(art).toBeVisible();
  expect(await art.evaluate((el) => getComputedStyle(el).animationName)).toBe('leonida-fade, leonida-tilt');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  expect(await page.locator('.leonida-hero-art').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});

test('visitors are invited to the Map and to join', async ({ page }) => {
  await page.goto('/');
  const progress = page.getByRole('region', { name: 'Make your mark' });
  await expect(progress).toBeVisible();
  await expect(progress.getByRole('link', { name: /31 places to find/ })).toHaveAttribute('href', '/map/');
  await expect(progress.getByRole('link', { name: /Earn rep and badges/ })).toHaveAttribute('href', '/signup/');
});

test('the new sections come after the stories, in order, under one H1', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(['Welcome to Leonida']);
  // No stories in this build: the desk shows its empty state ("Articles").
  // "Trending now" needs Snapmatic posts, which this build may not have had
  // when the page was pre-built (home-actions.spec.ts checks it with posts).
  const headings = await page.locator('main h2').evaluateAll((els) => els.map((el) => el.textContent?.trim()));
  expect(headings.filter((text) => text !== 'Trending now')).toEqual(['Articles', 'Make your mark', 'Explore the state', 'Share your Leonida']);
  if (headings.includes('Trending now')) expect(headings.indexOf('Trending now')).toBe(1);
});
