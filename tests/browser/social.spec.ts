import { test, expect } from '@playwright/test';

// Social pages query Supabase on the server; allow for slow test networks.
test.describe.configure({ timeout: 60_000 });
const slow = { timeout: 20_000 };

test('the nav has Articles and Social sections', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Secondary' });
  await expect(nav.getByRole('link', { name: 'Articles' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Snapmatic' }).click();
  await expect(page).toHaveURL(/\/social\/$/, slow);
  await expect(nav.getByRole('link', { name: 'Snapmatic' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Snapmatic', slow);
});

test('signed-out visitors can read Social and are invited to join', async ({ page }) => {
  await page.goto('/social/');
  await expect(page.locator('h1')).toHaveCount(1);
  const timeline = page.getByRole('navigation', { name: 'Timeline' });
  await expect(timeline.getByRole('link', { name: 'For you' })).toHaveAttribute('aria-current', 'page');
  await expect(timeline.getByRole('link', { name: 'Following' })).toHaveAttribute('href', /\/login\//);
  await expect(page.getByRole('link', { name: 'Join', exact: true })).toHaveAttribute('href', '/signup/');
  await expect(page.getByRole('link', { name: 'Write a post' })).toHaveCount(0);
});

test('posting, composing and messages require sign-in', async ({ page }) => {
  await page.goto('/social/compose/');
  await expect(page).toHaveURL(/\/login\/\?next=%2Fsocial%2Fcompose%2F|\/login\/\?next=\/social\/compose\//);
  await page.goto('/social/messages/');
  await expect(page).toHaveURL(/\/login\/\?next=/);
  await page.goto('/social/messages/8b7c1b7e-2f7e-4c8a-9a51-3f2a1d6c9e10/');
  await expect(page).toHaveURL(/\/login\/\?next=/);
});

test('unknown social posts are not found', async ({ request }) => {
  const headers = { 'user-agent': 'Googlebot/2.1' };
  expect((await request.get('/social/post/8b7c1b7e-2f7e-4c8a-9a51-3f2a1d6c9e10/', { headers })).status()).toBe(404);
  expect((await request.get('/social/post/not-a-uuid/', { headers })).status()).toBe(404);
});

test('phones: tab bar has Articles, Social, Search, Messages and Account', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/social/');
  const tabs = page.getByRole('navigation', { name: 'Primary' });
  await expect(tabs.getByRole('link')).toHaveText(['Articles', 'Snapmatic', 'Messages', 'Sign in']);
  await expect(tabs.getByRole('button', { name: 'Search' })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Snapmatic' })).toHaveAttribute('aria-current', 'page');
  // Saved stories is an app on the phone home screen (the menu button on phones).
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('dialog', { name: 'Phone' }).getByRole('link', { name: 'Saved' })).toHaveAttribute('href', '/saved/');
});

test('post cards show author, time, staff badge, replies and likes (demo data)', async ({ page }) => {
  await page.goto('/social/');
  const posts = page.getByRole('article');
  await expect(posts).toHaveCount(2, slow);
  const first = posts.first();
  await expect(first.getByRole('link', { name: 'Lucia', exact: true })).toHaveAttribute('href', '/u/lucia_vc/');
  await expect(first.getByText('@lucia_vc')).toBeVisible();
  await expect(first.locator('time')).toHaveText('5m');
  await expect(first.getByRole('link', { name: 'Reply, 3 replies' })).toHaveAttribute('href', /\/social\/post\//);
  await expect(posts.nth(1).getByLabel('Vice City Feed staff')).toBeVisible();
  await expect(posts.nth(1).getByRole('button', { name: /Unlike, 48 likes/ })).toHaveAttribute('aria-pressed', 'true');

  // Signed out: liking sends you to sign in.
  await first.getByRole('button', { name: /^Like, 12 likes/ }).click();
  await expect(page).toHaveURL(/\/login\//, slow);
});

test('a post opens its thread with a reply box', async ({ page }) => {
  await page.goto('/social/post/00000000-0000-4000-8000-000000000001/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Post', slow);
  await expect(page.getByText('Counting down to Leonida.')).toBeVisible();
  await expect(page.getByText('Sign in to reply.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/social/');
});

test('the main nav is five rectangular tabs with an underline on the selected one', async ({ page }) => {
  await page.goto('/the-map/');
  const nav = page.getByRole('navigation', { name: 'Secondary' });
  await expect(nav.getByRole('link')).toHaveText(['Articles', 'Snapmatic', 'Map', 'Album', 'Browser']);
  // Article desks (GTA VI, Vehicles, Media) count as Articles.
  await expect(nav.getByRole('link', { name: 'Articles' })).toHaveAttribute('aria-current', 'page');
  const tab = await nav.getByRole('link', { name: 'Articles' }).evaluate((el) => getComputedStyle(el).borderRadius);
  expect(tab).toBe('0px');
  const line = page.locator('.nav-pill-indicator');
  await expect(line).toHaveCSS('opacity', '1');
  const [lineBox, labelBox] = await Promise.all([
    line.boundingBox(),
    nav.getByRole('link', { name: 'Articles' }).locator('[data-nav-label]').boundingBox(),
  ]);
  expect(Math.abs(lineBox!.x - labelBox!.x)).toBeLessThan(2);
  expect(Math.abs(lineBox!.width - labelBox!.width)).toBeLessThan(2);
  expect(lineBox!.height).toBeLessThanOrEqual(4);
});

test('header buttons: faint ring at rest, stronger ring on hover', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const search = page.getByRole('banner').getByRole('button', { name: 'Search' });
  const ring = () => search.evaluate((el) => getComputedStyle(el).boxShadow);
  const atRest = await ring();
  expect(atRest).toMatch(/0\.1\) 0px 0px 0px 1px/);
  await search.hover();
  await expect.poll(ring).toMatch(/0\.25\) 0px 0px 0px 1px/);
});

test('Social: sidebar on desktop, hashtag and mention links, hashtag view', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/social/');
  const sidebar = page.getByRole('complementary', { name: 'Snapmatic sidebar' });
  await expect(sidebar.getByRole('heading', { name: 'Trending in Leonida' })).toBeVisible(slow);
  await expect(sidebar.getByRole('heading', { name: 'Who to follow' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: /#gta6/ })).toHaveAttribute('href', '/social/?tag=gta6');

  const post = page.getByRole('article').nth(1);
  await expect(post.getByRole('link', { name: '@lucia_vc' })).toHaveAttribute('href', '/u/lucia_vc/');
  await post.getByRole('link', { name: '#Trailer3' }).click();
  await expect(page).toHaveURL(/\/social\/\?tag=trailer3$/, slow);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('trailer3', slow);
  await expect(page.getByRole('link', { name: 'Back to Snapmatic' })).toHaveAttribute('href', '/social/');
});

test('Social on phones: trending chips and who to follow cards', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/social/');
  await expect(page.getByRole('navigation', { name: 'Trending hashtags' }).getByRole('link').first()).toHaveText('#gta6', slow);
  await expect(page.getByRole('heading', { name: 'Who to follow' })).toBeVisible();
  await expect(page.getByRole('complementary', { name: 'Snapmatic sidebar' })).toBeHidden();
});

test('notifications and chat live under /social, old addresses redirect', async ({ request, page }) => {
  for (const [from, to] of [['/notifications/', '/social/notifications/'], ['/messages/', '/social/messages/'], ['/messages/abc/', '/social/messages/abc/']]) {
    const response = await request.get(from, { maxRedirects: 0 });
    expect(response.status(), from).toBe(308);
    expect(response.headers()['location'], from).toBe(to);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/social/');
  const nav = page.getByRole('navigation', { name: 'Snapmatic', exact: true });
  await expect(nav.getByRole('link', { name: 'Notifications' })).toHaveAttribute('href', /social(%2F|\/)notifications/, slow);
  await expect(nav.getByRole('link', { name: 'Chat' })).toHaveAttribute('href', /social(%2F|\/)messages/);
});

test('header image: fills the header on desktop, shown at full size on phones', async ({ page }) => {
  const size = () => page.locator('header.header-bar').evaluate((el) => getComputedStyle(el).backgroundSize);
  const image = () => page.locator('header.header-bar').evaluate((el) => getComputedStyle(el).backgroundImage);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  expect(await image()).toContain('/header-bg.jpg');
  expect(await image()).toMatch(/^linear-gradient/);
  expect(await size()).toMatch(/^100% 100%, cover/);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/social/');
  expect(await image()).toContain('/header-bg.jpg');
  // Not shrunk to the short phone header, which would blur the grain away.
  expect(await size()).toMatch(/^100% 100%, 1672px 320px/);
});

test('the header logo is small and sized: a 400px file, with width and height, loaded first', async ({ page }) => {
  const responses: { url: string; size: number }[] = [];
  page.on('response', async (response) => {
    if (response.url().includes('/images/logo')) responses.push({ url: response.url(), size: (await response.body()).length });
  });
  await page.goto('/');
  const logo = page.locator('header .site-logo-mark');
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img) => [(img as HTMLImageElement).naturalWidth, img.getAttribute('width'), img.getAttribute('height'), img.getAttribute('fetchpriority')])).toEqual([400, '400', '198', 'high']);
  await expect.poll(() => responses.length).toBeGreaterThan(0);
  for (const { size } of responses) expect(size).toBeLessThan(40_000);
});

test('header shrinks with transforms only: its layout height never changes while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const header = page.locator('header.header-bar');
  const read = () =>
    header.evaluate((el) => {
      const logo = el.querySelector('.site-logo-mark')!.getBoundingClientRect();
      return { layout: (el as HTMLElement).offsetHeight, transform: getComputedStyle(el).transform, logo: logo.height, bottom: el.getBoundingClientRect().bottom };
    });
  const top = await read();
  await page.mouse.wheel(0, 400);
  await expect.poll(async () => (await read()).transform).not.toBe(top.transform);
  const scrolled = await read();
  expect(scrolled.layout).toBe(top.layout);
  expect(scrolled.logo).toBeLessThan(top.logo * 0.8);
  // Visually slimmer (its bottom edge moved up) without re-laying out.
  expect(scrolled.bottom).toBeLessThan(top.bottom - 20);
});

test('header fade: the lower part fades to pure black with a black edge; the logo stays on top at full strength', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await page.goto('/');
  const style = await page.locator('header.header-bar').evaluate((el) => {
    const css = getComputedStyle(el);
    return { image: css.backgroundImage, edge: css.borderBottomColor, edgeWidth: css.borderBottomWidth };
  });
  // Clear over the top quarter (around the logo), solid black at the bottom.
  expect(style.image).toMatch(/^linear-gradient\(rgba\(0, 0, 0, 0\) 0%, rgba\(0, 0, 0, 0\) 25%,.*rgb\(0, 0, 0\) 100%\), url\(/);
  // The 1px edge is black like the page, so no line of the pattern shows there.
  expect(style).toMatchObject({ edge: 'rgb(0, 0, 0)', edgeWidth: '1px' });
  const logo = await page.locator('header .site-logo-mark').evaluate((el) => getComputedStyle(el).opacity);
  expect(logo).toBe('1');
});
