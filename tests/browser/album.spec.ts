import { test, expect, type Page } from '@playwright/test';

// Drag the album singles into your own play order (saved on this device).
test.describe.configure({ timeout: 60_000 });

const OFFICIAL = ['That’s It', 'RHYNO', 'Sexy Magic', 'Last Thing You Need'];

async function open(page: Page) {
  // The YouTube player and thumbnails are not needed here.
  await page.route(/youtube\.com|ytimg\.com|googlevideo\.com/, (route) => route.abort());
  await page.goto('/album/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
}

const rows = (page: Page) => page.locator('[data-reorder-key]');
const titles = (page: Page) =>
  rows(page).evaluateAll((els) => els.map((el) => el.querySelector('[data-album-track] .font-semibold')!.textContent!.trim()));
const starts = async (page: Page) => (await titles(page)).map((title) => OFFICIAL.find((name) => title.startsWith(name)) ?? title);

test('desktop: drag a single to change the play order; it is remembered, and Reset puts it back', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await expect(page.getByText('Drag singles to change the play order.')).toBeVisible();
  expect((await starts(page)).slice(0, 4)).toEqual(OFFICIAL);

  // Pick the second single, so we can check a drag does not change what is playing.
  await page.locator('[data-album-track="rhyno"]').click();
  await expect(page.locator('[data-album-track="rhyno"]')).toHaveAttribute('aria-current', 'true');

  // Drag the fourth single to the top (by the row itself, not the grip).
  const from = (await rows(page).nth(3).boundingBox())!;
  const to = (await rows(page).nth(0).boundingBox())!;
  await page.mouse.move(from.x + 140, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 140, to.y + to.height / 2, { steps: 15 });
  await expect(page.locator('[data-lifted]')).toHaveCount(1);
  await expect.poll(async () => (await starts(page)).slice(0, 4)).toEqual(['Last Thing You Need', 'That’s It', 'RHYNO', 'Sexy Magic']);
  await page.mouse.up();
  await expect(page.locator('[data-lifted]')).toHaveCount(0);

  // Dropping it did not play it: RHYNO is still the current single.
  await expect(page.locator('[data-album-track="rhyno"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.locator('[data-album-track="last-thing-you-need"]')).not.toHaveAttribute('aria-current', 'true');
  // Numbers follow the new order.
  await expect(page.locator('[data-album-track="last-thing-you-need"]')).toContainText('1');
  await expect(page.getByText('Your play order')).toBeVisible();

  // Keyboard: the grip moves a single with the arrow keys.
  await page.getByRole('button', { name: /^Move Sexy Magic, number 4 of/ }).focus();
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await starts(page)).slice(0, 4)).toEqual(['Last Thing You Need', 'That’s It', 'Sexy Magic', 'RHYNO']);
  await expect(page.getByRole('button', { name: /^Move Sexy Magic, number 3 of/ })).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Single 4 moved to position 3' })).toBeAttached();

  // Remembered on this device.
  await page.reload();
  await expect.poll(async () => (await starts(page)).slice(0, 4)).toEqual(['Last Thing You Need', 'That’s It', 'Sexy Magic', 'RHYNO']);

  // Reset order: back to the official order.
  await page.getByRole('button', { name: 'Reset order' }).click();
  await expect.poll(async () => (await starts(page)).slice(0, 4)).toEqual(OFFICIAL);
  await expect(page.getByRole('button', { name: 'Reset order' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('vcf-album-order'))).toBeNull();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('press and hold lifts a single to drag it; a tap still picks it; a swipe scrolls', async ({ page }) => {
    await open(page);
    const list = page.locator('ol').filter({ has: page.locator('[data-reorder-key]') });
    await list.scrollIntoViewIfNeeded();
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y!, id: 1 }] });

    // A quick swipe up over the list scrolls the page and moves nothing.
    let from = (await rows(page).nth(2).boundingBox())!;
    const scrolled = await page.evaluate(() => window.scrollY);
    await touch('touchStart', 150, from.y + from.height / 2);
    for (let step = 1; step <= 8; step += 1) await touch('touchMove', 150, from.y + from.height / 2 - step * 15);
    await touch('touchEnd');
    await page.waitForTimeout(400);
    expect((await starts(page)).slice(0, 4)).toEqual(OFFICIAL);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled);

    // Let the swipe's fling finish, then bring the list to the middle of the
    // screen (a fling can leave it under the fixed header, where a press
    // would land on the header instead).
    await page.waitForTimeout(600);
    await rows(page).nth(1).evaluate((row) => row.scrollIntoView({ block: 'center' }));
    await expect
      .poll(async () => {
        // Still for half a second: a touch that stops a fling is not a press.
        const a = await page.evaluate(() => window.scrollY);
        await page.waitForTimeout(500);
        return a === (await page.evaluate(() => window.scrollY));
      })
      .toBe(true);

    // Press and hold the third single, then drag it to the top.
    from = (await rows(page).nth(2).boundingBox())!;
    const to = (await rows(page).nth(0).boundingBox())!;
    const y0 = from.y + from.height / 2;
    await touch('touchStart', 150, y0);
    await page.waitForTimeout(350);
    await expect(page.locator('[data-lifted]')).toHaveCount(1);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', 150, y0 + ((to.y + to.height / 2 - y0) * step) / 10);
    await expect.poll(async () => (await starts(page)).slice(0, 4)).toEqual(['Sexy Magic', 'That’s It', 'RHYNO', 'Last Thing You Need']);
    await touch('touchEnd');
    await expect(page.locator('[data-lifted]')).toHaveCount(0);

    // A quick tap still picks a single.
    await page.locator('[data-album-track="rhyno"]').tap();
    await expect(page.locator('[data-album-track="rhyno"]')).toHaveAttribute('aria-current', 'true');
  });
});

test('“Flower In A Hurricane” by Justice is on the Album page, streamed from Justice’s official YouTube upload', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  const row = page.locator('[data-album-track="flower-in-a-hurricane"]');
  await expect(row).toContainText('Flower In A Hurricane');
  await expect(row).toContainText('Bonus');
  await expect(row).toContainText('Justice (ft. Tame Impala, SZA, King Gizzard & the Lizard Wizard)');
  // Listed after the six singles; no length is made up (the player reports it).
  expect((await starts(page)).at(-1)).toBe('Flower In A Hurricane');
  await expect(rows(page)).toHaveCount(7);
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('heading', { level: 2, name: 'Flower In A Hurricane' })).toBeVisible();
  await expect(page.getByText('Justice on YouTube')).toBeVisible();
});

test('Leonida Radio: the songs are stations on a dial; tapping one tunes to it, and the dial follows your order', async ({ page }) => {
  await open(page);
  const dial = page.locator('[data-radio-dial]');
  const stations = dial.getByRole('list', { name: 'Radio stations' }).getByRole('button');
  await expect(stations).toHaveCount(7);
  await expect(stations.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Station 1 of 7')).toBeVisible();

  // Tune to RHYNO: the dial, the list and the title follow.
  await dial.locator('[data-radio-station="rhyno"]').click();
  await expect(dial.locator('[data-radio-station="rhyno"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-album-track="rhyno"]')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('heading', { level: 2, name: 'RHYNO' })).toBeVisible();
  await expect(page.getByText('Station 2 of 7')).toBeVisible();
  // The needle turns to the station (transform only), and every station is a good size to tap.
  const sizes = await stations.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(44);

  // Stations follow your own play order: move Sexy Magic to the top of the list.
  await page.getByRole('button', { name: /^Move Sexy Magic, number 3 of/ }).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(stations.nth(0)).toHaveAttribute('data-radio-station', 'sexy-magic');
});
