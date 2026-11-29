import { test, expect } from '@playwright/test';

// The home page against the in-memory Supabase stand-in, which has posts
// (tests/mock-supabase/server.mjs): "Trending now" on Snapmatic.
test.describe.configure({ timeout: 60_000 });

test('Trending now shows Snapmatic posts that open the post', async ({ page }) => {
  await page.goto('/');
  const trending = page.getByRole('region', { name: 'Trending now' });
  await expect(trending.getByRole('heading', { level: 2, name: 'Trending now' })).toBeVisible({ timeout: 20_000 });
  const lucia = trending.getByRole('listitem').filter({ hasText: 'Hello from Lucia' });
  await expect(lucia).toHaveCount(1);
  await expect(lucia.getByRole('link')).toHaveAttribute('href', '/social/post/dddddddd-0000-4000-8000-000000000001/');
  await expect(lucia).toContainText('@lucia');
  await expect(trending.getByRole('link', { name: 'See all posts' })).toHaveAttribute('href', '/social/');
  await lucia.getByRole('link').click();
  await expect(page).toHaveURL(/\/social\/post\/dddddddd-0000-4000-8000-000000000001\/$/, { timeout: 20_000 });
});
