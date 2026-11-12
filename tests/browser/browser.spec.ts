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
          const link = (href, text) => '<div class="gsc-result"><a class="gs-title" target="' + target + '" href="' + href + '">' + text + '</a></div>';
          document.getElementById(options.div).innerHTML =
            '<div class="gsc-control-cse" data-overlay="' + options.attributes.overlayResults + '" data-run="' + Date.now() + '">' +
            link('https://example.com/result', 'Result for ' + query) +
            link('https://www.youtube.com/watch?v=J9JAQTgVmFE', 'Video for ' + query) +
            link('https://www.vicecityfeed.com/album/', 'Vice City Feed for ' + query) +
            '</div>';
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
  // Searching opened nothing else.
  expect(page.context().pages()).toHaveLength(1);
  // Results stay in the window: Google is told not to use its pop-up overlay.
  await expect(win(page).locator('.gsc-control-cse')).toHaveAttribute('data-overlay', 'false');
  // The site's own Google engine is the one asked.
  expect(scripts).toHaveLength(1);
  expect(GOOGLE_CSE_ID).toBe('435b9f244c4c1450b');
  expect(new URL(scripts[0]).searchParams.get('cx')).toBe(GOOGLE_CSE_ID);
  await expect(win(page).locator('[data-tab-button][aria-current="true"]')).toHaveText('trailer 3 GTA 6');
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

/** Google's stand-in script, our "can this site be framed?" answer, and stub pages for the sites. */
async function stubWeb(page: Page, frameable: 'yes' | 'no' | 'unknown' = 'yes') {
  const asked: string[] = [];
  await page.route(/^https:\/\/cse\.google\.com\/cse\.js/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_GOOGLE }));
  await page.route(/\/api\/browser\/frameable/, (route) => {
    asked.push(new URL(route.request().url()).searchParams.get('url') ?? '');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ frameable }) });
  });
  await page.route(/^https:\/\/example\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Example page</h1>' }));
  await page.route(/^https:\/\/www\.youtube-nocookie\.com\//, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Player</h1>' }));
  return asked;
}

async function searchFor(page: Page, text: string) {
  await box(page).fill(text);
  await box(page).press('Enter');
}

test('a clicked result opens inside the tab, not in a new browser tab; Back returns to the same results', async ({ page }) => {
  const asked = await stubWeb(page, 'yes');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  await searchFor(page, 'map');
  const result = win(page).getByRole('link', { name: 'Result for map GTA 6' });
  const run = await win(page).locator('.gsc-control-cse').getAttribute('data-run');
  await result.click();

  // The site shows in a frame in this window; no browser tab or window opened.
  const frame = win(page).locator('iframe');
  await expect(frame).toHaveAttribute('src', 'https://example.com/result');
  await expect(page.frameLocator('[data-browser-window] iframe').getByRole('heading', { name: 'Example page' })).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
  await expect(page).toHaveURL(/\/browser\/\?q=map$/);
  expect(asked).toEqual(['https://example.com/result']);
  // The frame cannot take over the window around it.
  expect(await frame.getAttribute('sandbox')).not.toContain('allow-top-navigation');
  // The tab is named after the page, and there is always a way to the site itself.
  await expect(win(page).locator('[data-tab-button][aria-current="true"]')).toHaveText('Result for map GTA 6');
  await expect(win(page).getByRole('link', { name: /Open site/ })).toHaveAttribute('href', 'https://example.com/result');
  // The frame fills the window from side to side.
  const [frameBox, winBox] = [(await frame.boundingBox())!, (await win(page).boundingBox())!];
  expect(winBox.width - frameBox.width).toBeLessThanOrEqual(4);
  expect(frameBox.height).toBeGreaterThan(400);

  // Back: the very same results (not searched again); Forward: the page again.
  await win(page).getByRole('button', { name: 'Back' }).click();
  await expect(result).toBeVisible();
  await expect(win(page).locator('iframe')).toHaveCount(0);
  expect(await win(page).locator('.gsc-control-cse').getAttribute('data-run')).toBe(run);
  await win(page).getByRole('button', { name: 'Forward' }).click();
  await expect(win(page).locator('iframe')).toHaveAttribute('src', 'https://example.com/result');
});

test('a YouTube result plays in the tab; a Vice City Feed result opens that page of the site', async ({ page }) => {
  const asked = await stubWeb(page, 'no');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  await searchFor(page, 'trailer');
  await win(page).getByRole('link', { name: 'Video for trailer GTA 6' }).click();
  await expect(win(page).locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/J9JAQTgVmFE?autoplay=1&rel=0');
  // Videos use YouTube's own player, so no site needs asking.
  expect(asked).toEqual([]);
  expect(page.context().pages()).toHaveLength(1);

  await win(page).getByRole('button', { name: 'Back' }).click();
  await win(page).getByRole('link', { name: 'Vice City Feed for trailer GTA 6' }).click();
  await expect(page).toHaveURL(/\/album\/$/);
  expect(page.context().pages()).toHaveLength(1);
});

test('a site that refuses to be shown inside other websites gets a clear notice with a way to open it', async ({ page }) => {
  await stubWeb(page, 'no');
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  await searchFor(page, 'forum');
  await win(page).getByRole('link', { name: 'Result for forum GTA 6' }).click();
  await expect(win(page).getByRole('heading', { name: "example.com can't be shown inside this window" })).toBeVisible();
  await expect(win(page).getByText("doesn't allow other websites to display its pages")).toBeVisible();
  await expect(win(page).getByRole('link', { name: /^Open example\.com/ })).toHaveAttribute('href', 'https://example.com/result');
  await expect(win(page).locator('iframe')).toHaveCount(0);
  expect(page.context().pages()).toHaveLength(1);
});

test('tabs: open, switch, close; each tab keeps its own page and history', async ({ page }) => {
  await stubWeb(page, 'yes');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  const tabs = win(page).getByRole('list', { name: 'Browser tabs' }).locator('[data-tab-button]');
  await expect(tabs).toHaveText(['New tab']);
  await searchFor(page, 'map');
  await expect(win(page).getByRole('link', { name: 'Result for map GTA 6' })).toBeVisible();

  // A new tab opens on the start page, in front, ready to type in.
  await win(page).getByRole('button', { name: 'Open a new tab' }).click();
  await expect(tabs).toHaveText(['map GTA 6', 'New tab']);
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();
  await expect(box(page)).toBeFocused();
  await expect(box(page)).toHaveValue('');
  await expect(win(page).getByRole('button', { name: 'Back' })).toBeDisabled();
  await expect(page).toHaveURL(/\/browser\/$/);

  // Its own search and history.
  await searchFor(page, 'cars');
  await expect(win(page).getByRole('link', { name: 'Result for cars GTA 6' })).toBeVisible();
  await expect(tabs).toHaveText(['map GTA 6', 'cars GTA 6']);

  // Back on the first tab, its results are still there (not loaded again) and the bar shows its search.
  await tabs.nth(0).click();
  await expect(win(page).getByRole('link', { name: 'Result for map GTA 6' })).toBeVisible();
  await expect(win(page).getByRole('link', { name: 'Result for cars GTA 6' })).toBeHidden();
  await expect(box(page)).toHaveValue('map');
  await expect(page).toHaveURL(/\/browser\/\?q=map$/);

  // Arrow keys move between tabs.
  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(1)).toHaveAttribute('aria-current', 'true');
  await expect(tabs.nth(1)).toBeFocused();
  await expect(box(page)).toHaveValue('cars');

  // Closing the tab in front shows its neighbour; closing the last one leaves a fresh tab.
  await win(page).getByRole('button', { name: 'Close tab: cars GTA 6' }).click();
  await expect(tabs).toHaveText(['map GTA 6']);
  await expect(win(page).getByRole('link', { name: 'Result for map GTA 6' })).toBeVisible();
  await win(page).getByRole('button', { name: 'Close tab: map GTA 6' }).click();
  await expect(tabs).toHaveText(['New tab']);
  await expect(win(page).getByRole('heading', { name: 'Search the web for GTA 6' })).toBeVisible();

  // Up to eight tabs.
  for (let i = 0; i < 7; i += 1) await win(page).getByRole('button', { name: 'Open a new tab' }).click();
  await expect(tabs).toHaveCount(8);
  await expect(win(page).getByRole('button', { name: 'Open a new tab' })).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});

test('the bar is an address bar too: a typed web address opens that site in the tab', async ({ page }) => {
  const asked = await stubWeb(page, 'yes');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });

  // No "https://" needed, as in a real browser.
  await searchFor(page, 'example.com/guide');
  const frame = win(page).locator('iframe');
  await expect(frame).toHaveAttribute('src', 'https://example.com/guide');
  await expect(page.frameLocator('[data-browser-window] iframe').getByRole('heading', { name: 'Example page' })).toBeVisible();
  expect(asked).toEqual(['https://example.com/guide']);
  expect(page.context().pages()).toHaveLength(1);
  // The bar shows the address and the tab is named after the site.
  await expect(box(page)).toHaveValue('https://example.com/guide');
  await expect(win(page).locator('[data-tab-button][aria-current="true"]')).toHaveText('example.com');
  // Addresses are not put in the page's own link (only searches are shareable).
  await expect(page).toHaveURL(/\/browser\/$/);

  // Words are still a search, kept to GTA 6; Back returns to the site.
  await searchFor(page, 'release date');
  await expect(win(page).getByRole('link', { name: 'Result for release date GTA 6' })).toBeVisible();
  await win(page).getByRole('button', { name: 'Back' }).click();
  await expect(win(page).locator('iframe')).toHaveAttribute('src', 'https://example.com/guide');
  await expect(box(page)).toHaveValue('https://example.com/guide');

  // A full address works too, including a YouTube link (it plays in the tab).
  await searchFor(page, 'https://youtu.be/J9JAQTgVmFE');
  await expect(win(page).locator('iframe')).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/J9JAQTgVmFE?autoplay=1&rel=0');

  // An address on this site opens that page of the site.
  await searchFor(page, 'vicecityfeed.com/album');
  await expect(page).toHaveURL(/\/album\/?$/);
});

test('a typed address that cannot be shown here says why: not secure, or refused by the site', async ({ page }) => {
  await stubWeb(page, 'no');
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  await searchFor(page, 'http://example.com/old');
  await expect(win(page).getByRole('heading', { name: "example.com can't be shown inside this window" })).toBeVisible();
  await expect(win(page).getByText("doesn't use a secure (https) connection")).toBeVisible();
  await searchFor(page, 'example.com');
  await expect(win(page).getByText("doesn't allow other websites to display its pages")).toBeVisible();
  await expect(win(page).getByRole('link', { name: /^Open example\.com/ })).toHaveAttribute('href', 'https://example.com/');
  expect(page.context().pages()).toHaveLength(1);
});

test('phone: the tab in front is always fully in view in the tab strip', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/browser/');
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  const plus = win(page).getByRole('button', { name: 'Open a new tab' });
  for (let i = 0; i < 3; i += 1) await plus.click();
  const strip = (await win(page).getByRole('list', { name: 'Browser tabs' }).boundingBox())!;
  const inView = async (index: number) => {
    const tab = (await win(page).locator('[data-browser-tab]').nth(index).boundingBox())!;
    return tab.x >= strip.x - 1 && tab.x + tab.width <= strip.x + strip.width + 1;
  };
  // The newest tab (in front) is fully visible, with its close button, clear of the + button.
  await expect.poll(() => inView(3)).toBe(true);
  const close = (await win(page).getByRole('button', { name: 'Close tab: New tab' }).nth(3).boundingBox())!;
  expect(close.x + close.width).toBeLessThanOrEqual((await plus.boundingBox())!.x + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});

test('the framing check only answers for public https sites', async ({ request }) => {
  expect((await request.get('/api/browser/frameable/')).status()).toBe(400);
  expect((await request.get('/api/browser/frameable/?url=not-a-link')).status()).toBe(400);
  for (const url of ['https://127.0.0.1/', 'https://localhost/', 'http://example.com/', 'https://10.0.0.1/admin', 'https://www.google.com/']) {
    const response = await request.get(`/api/browser/frameable/?url=${encodeURIComponent(url)}`);
    expect(await response.json(), url).toEqual({ frameable: 'no' });
  }
});
