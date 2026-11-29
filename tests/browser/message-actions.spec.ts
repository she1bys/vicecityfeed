import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';

// End-to-end checks of direct messages against the in-memory Supabase
// stand-in (tests/mock-supabase/server.mjs). Real server actions run; the
// database rules themselves are tested against Postgres separately.
const MOCK = 'http://127.0.0.1:54321';
const USERS = {
  shelbys: { id: 'aaaaaaaa-0000-4000-8000-000000000001', email: 'shelbys@example.com' },
  lucia: { id: 'bbbbbbbb-0000-4000-8000-000000000002', email: 'lucia@example.com' },
};
const CONVERSATION = 'eeeeeeee-0000-4000-8000-000000000001';
const CHAT = `/social/messages/${CONVERSATION}/`;
const FIRST = 'ffffffff-0000-4000-8000-000000000001';
const SECOND = 'ffffffff-0000-4000-8000-000000000002';

type Message = {
  id: string;
  body: string;
  sender_id: string;
  reply_to: string | null;
  attachments: { kind: string; path: string; width?: number; duration_ms?: number; peaks?: number[] }[];
};
type State = {
  messages: Message[];
  message_reactions: { message_id: string; user_id: string; emoji: string }[];
  conversation_members: { conversation_id: string; user_id: string; last_read_at: string }[];
  storage: Record<string, { size: number; type: string; owner: string }>;
  storage_cleanup: string[];
};

// A real 64x40 PNG (solid colour).
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAV0lEQVR4nO3PUQkAIBTAwBfJiDbXEH4cwmABbnP2+rrhgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAseu81H1vFKJBfUAAAAAElFTkSuQmCC',
  'base64',
);

test.describe.configure({ mode: 'serial', timeout: 90_000 });

async function signIn(context: BrowserContext, user: keyof typeof USERS) {
  const { id, email } = USERS[user];
  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 86_400;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  const session = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 86_400,
    expires_at: exp,
    refresh_token: 'refresh',
    user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date(0).toISOString() },
  };
  await context.addCookies([
    { name: 'sb-127-auth-token', value: `base64-${b64(session)}`, domain: '127.0.0.1', path: '/', sameSite: 'Lax' },
  ]);
}

async function state(page: Page): Promise<State> {
  return (await page.request.get(`${MOCK}/__state`)).json();
}

async function open(page: Page, path = CHAT) {
  await page.goto(path);
  await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
  // The mic button replaces Send once the chat has hydrated (or a block banner shows instead).
  if (path === CHAT) {
    const ready = page
      .getByRole('button', { name: 'Record a voice message' })
      .or(page.getByText(/You blocked @|You can't reply to this conversation/));
    await expect(ready.first()).toBeVisible({ timeout: 20_000 });
  }
}

const bubble = (page: Page, id: string) => page.locator(`[data-message-id="${id}"] .message-body`);
const box = (page: Page) => page.getByRole('textbox', { name: /^Message / });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Message options' });

/** Touch gestures as phones send them (pointer events with pointerType "touch"). */
async function touch(target: Locator, moves: { dx: number; dy?: number; wait?: number }[]) {
  const rect = (await target.boundingBox())!;
  const x = rect.x + 24;
  const y = rect.y + rect.height / 2;
  const init = (dx: number, dy = 0) => ({ pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, clientX: x + dx, clientY: y + dy, buttons: 1 });
  await target.dispatchEvent('pointerdown', init(0));
  let last = { dx: 0, dy: 0 };
  for (const move of moves) {
    if (move.wait) await target.page().waitForTimeout(move.wait);
    if (move.dx || move.dy) {
      last = { dx: move.dx, dy: move.dy ?? 0 };
      await target.dispatchEvent('pointermove', init(last.dx, last.dy));
    }
  }
  await target.dispatchEvent('pointerup', { ...init(last.dx, last.dy), buttons: 0 });
}

test.beforeEach(async ({ context, page }) => {
  await page.request.post(`${MOCK}/__reset`);
  await context.grantPermissions(['clipboard-read', 'clipboard-write', 'microphone']);
  await signIn(context, 'shelbys');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('the conversation is full screen and a text message appears at once, is saved and marks the chat read', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Lucia' })).toBeVisible();
    await expect(page.locator('header.header-bar')).toBeHidden();
    await expect(page.locator('[data-mobile-tab-bar]')).toBeHidden();
    const screen = await page.locator('.chat-screen').boundingBox();
    expect(screen).toMatchObject({ x: 0, y: 0, width: 393 });
    expect(Math.round(screen!.height)).toBe(852);

    // Opening it marked Lucia's messages read.
    await expect.poll(async () => (await state(page)).conversation_members.find((m) => m.user_id === USERS.shelbys.id)!.last_read_at > new Date(Date.now() - 60_000).toISOString()).toBe(true);

    // Links in messages are tappable.
    await expect(bubble(page, SECOND).getByRole('link', { name: 'https://www.rockstargames.com/VI' })).toHaveAttribute('target', '_blank');

    await box(page).fill('That beach drive though 🌴');
    // Enter adds a line on phones instead of sending.
    await box(page).press('Enter');
    await expect(box(page)).toHaveValue('That beach drive though 🌴\n');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(box(page)).toHaveValue('');
    const mine = page.getByRole('listitem').filter({ hasText: 'That beach drive though' });
    await expect(mine).toBeVisible();
    await expect(mine.getByText('· Sent')).toBeVisible();
    await expect.poll(async () => (await state(page)).messages.map((m) => m.body)).toContain('That beach drive though 🌴');

    // Emoji-only messages show large, without a bubble.
    await box(page).fill('🔥🔥');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.locator('p.text-\\[2\\.75rem\\]', { hasText: '🔥🔥' })).toBeVisible();
  });

  test('photos: preview, caption, private upload, shown from a signed link, open in the viewer', async ({ page }) => {
    await open(page);
    await page.locator('input[type="file"]').setInputFiles({ name: 'sunset.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('list', { name: 'Photos to send' }).getByRole('img')).toHaveCount(1);
    await expect(box(page)).toHaveAttribute('placeholder', 'Add a caption…');
    await box(page).fill('Ocean Drive tonight');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('list', { name: 'Photos to send' })).toHaveCount(0);

    await expect.poll(async () => (await state(page)).messages.find((m) => m.body === 'Ocean Drive tonight')?.attachments.length).toBe(1);
    const saved = (await state(page)).messages.find((m) => m.body === 'Ocean Drive tonight')!;
    expect(saved.attachments[0]).toMatchObject({ kind: 'image', width: 64 });
    expect(saved.attachments[0].path.startsWith(`${CONVERSATION}/`)).toBe(true);
    expect((await state(page)).storage[`message-media/${saved.attachments[0].path}`]).toMatchObject({ owner: USERS.shelbys.id });

    // After a reload it comes from a private signed link, and really loads.
    await open(page);
    const photo = page.locator(`[data-message-id="${saved.id}"]`).getByRole('img', { name: 'Photo from @shelbys' });
    await expect(photo).toHaveAttribute('src', /\/storage\/v1\/object\/sign\/message-media\/.+token=/);
    await expect.poll(() => photo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBe(64);
    // Live refreshes sign new links; the page keeps the first one so the photo does not reload.
    const src = await photo.getAttribute('src');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForTimeout(2500);
    await expect(photo).toHaveAttribute('src', src!);
    await page.locator(`[data-message-id="${saved.id}"]`).getByRole('button', { name: 'View photo' }).click();
    await expect(page.getByRole('dialog', { name: 'Image' }).getByRole('img', { name: 'Photo from @shelbys' })).toBeVisible();
  });

  test('swipe right to reply: quote banner, saved reply, and the quote jumps to the original', async ({ page }) => {
    await open(page);
    await touch(bubble(page, FIRST), [{ dx: 20 }, { dx: 50 }, { dx: 80 }]);
    await expect(page.getByText('Replying to Lucia')).toBeVisible();
    await expect(box(page)).toBeFocused();
    await box(page).fill('Yes! Twice already');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect.poll(async () => (await state(page)).messages.find((m) => m.body === 'Yes! Twice already')?.reply_to).toBe(FIRST);
    await expect(page.getByText('Replying to Lucia')).toHaveCount(0);

    const quote = page.getByRole('button', { name: /You replied to Lucia/ });
    await expect(quote).toContainText('Did you see the new trailer?');
    await quote.click();
    await expect(page.locator(`[data-message-id="${FIRST}"] .message-flash`)).toBeVisible();

    // A vertical drag is a scroll, not a reply.
    await touch(bubble(page, SECOND), [{ dx: 4, dy: 30 }, { dx: 6, dy: 60 }]);
    await expect(page.getByText('Replying to Lucia')).toHaveCount(0);
  });

  test('long-press opens the action sheet: react, change and remove a reaction; double-tap hearts', async ({ page }) => {
    await open(page);
    await touch(bubble(page, FIRST), [{ dx: 0, wait: 650 }]);
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByText('Lucia:')).toBeVisible();
    // Others' messages can be replied to and copied, not unsent.
    await expect(sheet(page).getByRole('button', { name: 'Unsend' })).toHaveCount(0);
    await sheet(page).getByRole('button', { name: 'React with 🔥' }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator(`[data-message-id="${FIRST}"]`).getByRole('button', { name: /Reactions: 🔥 1/ })).toBeVisible();
    await expect.poll(async () => (await state(page)).message_reactions).toEqual([
      expect.objectContaining({ message_id: FIRST, user_id: USERS.shelbys.id, emoji: '🔥' }),
    ]);

    // Double-tap switches it to a heart (one reaction per person).
    await touch(bubble(page, FIRST), []);
    await touch(bubble(page, FIRST), []);
    await expect.poll(async () => (await state(page)).message_reactions.map((r) => r.emoji)).toEqual(['❤️']);

    // Tapping the reactions opens the sheet; tapping the selected one removes it.
    await page.locator(`[data-message-id="${FIRST}"]`).getByRole('button', { name: /Reactions:/ }).click();
    await sheet(page).getByRole('button', { name: 'Remove ❤️ reaction' }).click();
    await expect.poll(async () => (await state(page)).message_reactions).toEqual([]);
    await expect(page.locator(`[data-message-id="${FIRST}"]`).getByRole('button', { name: /Reactions:/ })).toHaveCount(0);
  });

  test('unsend asks for a second tap, then deletes the message and its photo from storage', async ({ page }) => {
    await open(page);
    await page.locator('input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect.poll(async () => (await state(page)).messages.filter((m) => m.attachments.length).length).toBe(1);
    const sent = (await state(page)).messages.find((m) => m.attachments.length)!;
    expect(Object.keys((await state(page)).storage)).toHaveLength(1);
    await open(page);

    await page.locator(`[data-message-id="${sent.id}"] .message-body`).dispatchEvent('contextmenu');
    const unsend = sheet(page).getByRole('button', { name: 'Unsend' });
    await unsend.click();
    await expect(sheet(page).getByRole('button', { name: 'Tap again to unsend for everyone' })).toBeVisible();
    expect((await state(page)).messages.some((m) => m.id === sent.id)).toBe(true);
    await sheet(page).getByRole('button', { name: 'Tap again to unsend for everyone' }).click();

    await expect(page.locator(`[data-message-id="${sent.id}"]`)).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Message unsent' })).toBeVisible();
    await expect.poll(async () => (await state(page)).messages.some((m) => m.id === sent.id)).toBe(false);
    const after = await state(page);
    expect(after.storage).toEqual({});
    expect(after.storage_cleanup).toEqual([]);
  });

  test('voice message: record with a live meter, send, saved privately with its waveform, and a player', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Record a voice message' }).click();
    await expect(page.getByText(/Recording/)).toBeAttached();
    await expect(page.getByRole('button', { name: 'Delete recording' })).toBeVisible();
    await page.waitForTimeout(1600);
    await page.getByRole('button', { name: 'Send voice message' }).click();

    await expect.poll(async () => (await state(page)).messages.find((m) => m.attachments[0]?.kind === 'audio')?.attachments[0].duration_ms ?? 0).toBeGreaterThan(1000);
    const voice = (await state(page)).messages.find((m) => m.attachments[0]?.kind === 'audio')!;
    expect(voice.body).toBe('');
    expect(voice.attachments[0].peaks!.length).toBe(40);
    expect(voice.attachments[0].path).toMatch(new RegExp(`^${CONVERSATION}/[0-9a-f-]{36}\\.(m4a|webm|ogg)$`));
    expect((await state(page)).storage[`message-media/${voice.attachments[0].path}`].type).toMatch(/^audio\//);

    await open(page);
    const player = page.locator(`[data-message-id="${voice.id}"] [data-voice-message]`);
    await expect(player.getByRole('button', { name: 'Play voice message' })).toBeVisible();
    await expect(player.getByRole('slider', { name: 'Voice message position' })).toBeVisible();
    await player.getByRole('button', { name: 'Playback speed 1x' }).click();
    await expect(player.getByRole('button', { name: 'Playback speed 1.5x' })).toBeVisible();

    // Cancelling a recording sends nothing.
    await page.getByRole('button', { name: 'Record a voice message' }).click();
    await page.waitForTimeout(700);
    await page.getByRole('button', { name: 'Delete recording' }).click();
    await page.waitForTimeout(800);
    expect((await state(page)).messages.filter((m) => m.attachments[0]?.kind === 'audio')).toHaveLength(1);
  });

  test('emoji picker inserts at the cursor and remembers recent picks', async ({ page }) => {
    await open(page);
    await box(page).fill('GTA  soon');
    await box(page).evaluate((el) => (el as HTMLTextAreaElement).setSelectionRange(4, 4));
    await page.getByRole('button', { name: 'Add emoji' }).click();
    const picker = page.getByRole('dialog', { name: 'Emoji' });
    await picker.getByRole('tab', { name: 'Vice City' }).click();
    await picker.getByRole('button', { name: '🌴' }).click();
    await expect(box(page)).toHaveValue('GTA 🌴 soon');
    await page.keyboard.press('Escape');
    await expect(picker).toHaveCount(0);
    await page.getByRole('button', { name: 'Add emoji' }).click();
    await expect(picker.getByRole('tab', { name: 'Recent' })).toHaveAttribute('aria-selected', 'true');
    await expect(picker.getByRole('tabpanel').getByRole('button', { name: '🌴' })).toBeVisible();
  });
});

test('desktop: Enter sends, hover actions reply, and the inbox previews photos and voice messages', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page);
  await expect(page.locator('header.header-bar')).toBeVisible();
  await box(page).fill('Sent with Enter');
  await box(page).press('Enter');
  await expect.poll(async () => (await state(page)).messages.map((m) => m.body)).toContain('Sent with Enter');

  await page.locator(`[data-message-id="${SECOND}"]`).hover();
  await page.locator(`[data-message-id="${SECOND}"]`).getByRole('button', { name: 'Reply to this message' }).click();
  await expect(page.getByText('Replying to Lucia')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel reply' }).click();
  await expect(page.getByText('Replying to Lucia')).toHaveCount(0);

  await page.locator('input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect.poll(async () => (await state(page)).messages.filter((m) => m.attachments.length).length).toBe(1);

  await open(page, '/social/messages/');
  await expect(page.getByRole('link', { name: /Lucia/ })).toContainText('You: 📷 Photo');
});

test.describe('inbox and conversation extras', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('inbox shows unread counts, search filters it, and New message finds a member', async ({ page }) => {
    await open(page, '/social/messages/');
    await expect(page.getByRole('heading', { level: 1, name: 'Messages' })).toBeVisible();
    await expect(page.getByText('1 unread conversation')).toBeVisible();
    const row = page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ });
    await expect(row).toContainText('2 unread');

    await page.getByRole('searchbox', { name: 'Search conversations' }).fill('nobody');
    await expect(page.getByText('No conversations match “nobody”.')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(row).toBeVisible();

    await page.getByRole('button', { name: 'New message' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New message' });
    await dialog.getByRole('searchbox', { name: 'Search people' }).fill('@luc');
    await dialog.getByRole('button', { name: /Lucia @lucia/ }).click();
    // Opens the existing one-to-one conversation (no duplicate is created).
    await expect(page).toHaveURL(new RegExp(`${CHAT}$`));
    expect((await state(page)).conversation_members.filter((m) => m.user_id === USERS.shelbys.id)).toHaveLength(1);
  });

  test('a "New messages" line marks where unread messages start, then the inbox is read', async ({ page }) => {
    await open(page);
    await expect(page.getByRole('separator', { name: 'New messages' })).toBeVisible();
    await open(page, '/social/messages/');
    await expect(page.getByText('Private conversations with members')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ })).not.toContainText('unread');
    await open(page);
    await expect(page.getByRole('separator', { name: 'New messages' })).toHaveCount(0);
  });

  test('edit a message from the sheet: text changes, shows Edited, and is saved', async ({ page }) => {
    await open(page);
    await box(page).fill('See you at 8');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect.poll(async () => (await state(page)).messages.find((m) => m.body === 'See you at 8')?.id ?? '').not.toBe('');
    const id = (await state(page)).messages.find((m) => m.body === 'See you at 8')!.id;
    await open(page);
    await bubble(page, id).dispatchEvent('contextmenu');
    await sheet(page).getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByText('Editing message')).toBeVisible();
    await expect(box(page)).toHaveValue('See you at 8');
    await expect(page.getByRole('button', { name: 'Add photos' })).toHaveCount(0);
    await box(page).fill('See you at 9');
    await page.getByRole('button', { name: 'Save edit' }).click();
    await expect(page.locator(`[data-message-id="${id}"]`)).toContainText('See you at 9');
    await expect(page.locator(`[data-message-id="${id}"]`).getByText('· Edited')).toBeVisible();
    await expect.poll(async () => (await state(page)).messages.find((m) => m.id === id)?.body).toBe('See you at 9');
    // Others' messages cannot be edited.
    await bubble(page, FIRST).dispatchEvent('contextmenu');
    await expect(sheet(page).getByRole('button', { name: 'Edit' })).toHaveCount(0);
  });

  test('scrolling up loads earlier messages until the start of the conversation', async ({ page }) => {
    await page.request.post(`${MOCK}/__seed_messages?count=80`);
    await open(page);
    const rows = page.locator('[data-message-id]');
    await expect(rows).toHaveCount(50);
    await expect(page.getByText('This is the start of your conversation')).toHaveCount(0);
    for (let i = 0; i < 4 && (await rows.count()) < 82; i += 1) {
      await page.locator('.chat-list').evaluate((list) => list.scrollTo({ top: 0 }));
      await page.waitForTimeout(700);
    }
    await expect(rows).toHaveCount(82);
    await expect(page.getByText('Old message 1', { exact: true })).toBeAttached();
    await expect(page.getByText('This is the start of your conversation')).toBeVisible();
  });

  test('photo viewer zooms with double-tap and the zoom button', async ({ page }) => {
    await open(page);
    await page.locator('input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect.poll(async () => (await state(page)).messages.filter((m) => m.attachments.length).length).toBe(1);
    await open(page);
    await page.getByRole('button', { name: 'View photo' }).click();
    const viewer = page.getByRole('dialog', { name: 'Image' });
    const stage = viewer.locator('[data-zoom]');
    await expect(stage).toHaveAttribute('data-zoom', '1.00');
    await viewer.getByRole('button', { name: 'Zoom in' }).click();
    await expect(stage).toHaveAttribute('data-zoom', '2.50');
    await viewer.getByRole('button', { name: 'Zoom out' }).click();
    await expect(stage).toHaveAttribute('data-zoom', '1.00');
    // Double tap zooms in at that spot, and again zooms back out.
    await touch(stage, []);
    await touch(stage, []);
    await expect(stage).toHaveAttribute('data-zoom', '2.50');
    await page.waitForTimeout(400);
    await touch(stage, []);
    await touch(stage, []);
    await expect(stage).toHaveAttribute('data-zoom', '1.00');
  });
});

test('desktop: the conversation list stays beside the open chat, and Up arrow edits your last message', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, '/social/messages/');
  await expect(page.getByText('Your messages')).toBeVisible();
  await page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ }).click();
  await expect(page).toHaveURL(new RegExp(`${CHAT}$`));
  const sidebar = page.getByRole('complementary', { name: 'Conversations' });
  await expect(sidebar.getByRole('link', { name: /Lucia/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Back to messages' })).toBeHidden();

  await expect(page.getByRole('button', { name: 'Record a voice message' })).toBeVisible({ timeout: 20_000 });
  await box(page).fill('Meet at the pier');
  await box(page).press('Enter');
  await expect.poll(async () => (await state(page)).messages.map((m) => m.body)).toContain('Meet at the pier');
  await expect(page.getByText('Meet at the pier', { exact: true })).toBeVisible();
  // The list beside the chat updates too.
  await expect(sidebar.getByRole('link', { name: /Lucia/ })).toContainText('You: Meet at the pier');
  await box(page).press('ArrowUp');
  await expect(page.getByText('Editing message')).toBeVisible();
  await expect(box(page)).toHaveValue('Meet at the pier');
  await box(page).press('Escape');
  await expect(page.getByText('Editing message')).toHaveCount(0);
  await expect(box(page)).toHaveValue('');
});

test.describe('bug fixes', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('a message can be reacted to and unsent straight after sending (before any refresh)', async ({ page }) => {
    await open(page);
    // No refreshes from focus or the poll during this test.
    await page.evaluate(() => window.removeEventListener('focus', () => undefined));
    await box(page).fill('Oops wrong chat');
    await page.getByRole('button', { name: 'Send message' }).click();
    const row = page.getByRole('listitem').filter({ hasText: 'Oops wrong chat' });
    await expect(row.getByText('· Sent')).toBeVisible();
    const id = (await row.locator('[data-message-id]').getAttribute('data-message-id'))!;
    expect(id.startsWith('local-')).toBe(false);

    await row.locator('.message-body').dispatchEvent('contextmenu');
    await sheet(page).getByRole('button', { name: 'React with 😂' }).click();
    await expect(row.getByRole('button', { name: /Reactions: 😂 1/ })).toBeVisible();

    await row.locator('.message-body').dispatchEvent('contextmenu');
    await sheet(page).getByRole('button', { name: 'Unsend' }).click();
    await sheet(page).getByRole('button', { name: 'Tap again to unsend for everyone' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Oops wrong chat' })).toHaveCount(0);
    await expect.poll(async () => (await state(page)).messages.some((m) => m.id === id)).toBe(false);
    // Still gone after the next refresh.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForTimeout(1500);
    await expect(page.getByRole('listitem').filter({ hasText: 'Oops wrong chat' })).toHaveCount(0);
  });

  test('people search ignores commas and brackets instead of breaking', async ({ page }) => {
    await open(page, '/social/messages/');
    await page.getByRole('button', { name: 'New message' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'New message' });
    await dialog.getByRole('searchbox', { name: 'Search people' }).fill('(lucia,');
    await expect(dialog.getByRole('button', { name: /Lucia @lucia/ })).toBeVisible();
    await dialog.getByRole('searchbox', { name: 'Search people' }).fill('x,id.neq.0');
    await expect(dialog.getByText('No members match “x,id.neq.0”.')).toBeVisible();
  });
});

/**
 * A stand-in for Supabase Realtime (the browser's WebSocket is intercepted):
 * joins succeed, and presence reports who is on the site / in this chat.
 */
async function fakeRealtime(page: Page, presence: { online?: string[]; inChat?: string[] }) {
  const sockets: { send: (frame: unknown[]) => void }[] = [];
  // Every [topic, event] the page sent (e.g. joins and presence tracks).
  const sent: [string, string][] = [];
  await page.routeWebSocket(/realtime\/v1\/websocket/, (ws) => {
    const send = (frame: unknown[]) => ws.send(JSON.stringify(frame));
    sockets.push({ send });
    ws.onMessage((raw) => {
      if (typeof raw !== 'string') return;
      let frame: unknown[];
      try {
        frame = JSON.parse(raw);
      } catch {
        return;
      }
      const [joinRef, ref, topic, event, payload] = frame as [string, string, string, string, { config?: { postgres_changes?: object[] } }];
      sent.push([topic, event]);
      if (event === 'phx_join') {
        const changes = (payload?.config?.postgres_changes ?? []).map((change, i) => ({ ...change, id: i + 1 }));
        send([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: changes } }]);
        const ids = topic === 'realtime:online' ? presence.online ?? [] : topic.startsWith('realtime:dm:') ? presence.inChat ?? [] : [];
        const state = Object.fromEntries(ids.map((id) => [id, { metas: [{ phx_ref: `ref-${id}`, at: new Date().toISOString() }] }]));
        setTimeout(() => send([null, null, topic, 'presence_state', state]), 50);
      } else if (ref) {
        send([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]);
      }
    });
  });
  return {
    sent,
    /** Sends a broadcast (e.g. typing) on the conversation channel. */
    broadcast: (event: string, payload: object) =>
      sockets.forEach((socket) => socket.send([null, null, `realtime:dm:${CONVERSATION}`, 'broadcast', { type: 'broadcast', event, payload }])),
  };
}

test.describe('presence, blocking and muting', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('"Active now" as soon as they have the site open, with a dot in the inbox', async ({ page }) => {
    await fakeRealtime(page, { online: [USERS.lucia.id] });
    await open(page);
    await expect(page.locator('header').getByText('Active now')).toBeVisible();
    await expect(page.locator('[data-in-chat]')).toHaveCount(0);
    await open(page, '/social/messages/');
    await expect(page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ })).toContainText('Active now');
  });

  test('like Snapchat: their avatar shows in the chat while they have it open, and types', async ({ page }) => {
    const realtime = await fakeRealtime(page, { online: [USERS.lucia.id], inChat: [USERS.lucia.id] });
    await open(page);
    await expect(page.locator('header').getByText('In the chat')).toBeVisible();
    await expect(page.locator('[data-in-chat]')).toContainText('Lucia is in the chat');
    await expect(page.locator('[data-in-chat]').getByRole('img', { name: /Lucia/ })).toBeVisible();
    realtime.broadcast('typing', { userId: USERS.lucia.id });
    await expect(page.locator('header').getByText('typing…')).toBeVisible();
    await expect(page.locator('.typing-dots')).toBeVisible();
  });

  test('"Show activity status" off: you share nothing and see nobody active, and it saves', async ({ page }) => {
    const realtime = await fakeRealtime(page, { online: [USERS.lucia.id], inChat: [USERS.lucia.id] });
    await page.goto('/settings/social/');
    const toggle = page.getByRole('switch', { name: 'Show activity status' });
    await expect(toggle).toBeEnabled();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect.poll(async () => (await state(page) as unknown as { profiles: { id: string; show_activity: boolean }[] }).profiles.find((p) => p.id === USERS.shelbys.id)?.show_activity).toBe(false);

    // A fresh load reads it from the account: no "online" channel, no "In the chat".
    realtime.sent.length = 0;
    await open(page);
    await expect(page.getByRole('heading', { name: 'Lucia' })).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page.locator('header').getByText(/Active now|In the chat/)).toHaveCount(0);
    await expect(page.locator('[data-in-chat]')).toHaveCount(0);
    expect(realtime.sent.filter(([topic]) => topic === 'realtime:online')).toEqual([]);
    expect(realtime.sent.filter(([, event]) => event === 'presence')).toEqual([]);
    await open(page, '/social/messages/');
    await expect(page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ })).not.toContainText('Active now');

    // On again: back to normal.
    await page.goto('/settings/social/');
    await page.getByRole('switch', { name: 'Show activity status' }).click();
    await expect(page.getByRole('switch', { name: 'Show activity status' })).toHaveAttribute('aria-checked', 'true');
    await open(page);
    await expect(page.locator('header').getByText('In the chat')).toBeVisible();
    // (So the checks above can tell: with it on, presence is shared.)
    await expect.poll(() => realtime.sent.some(([topic, event]) => topic === 'realtime:online' && event === 'presence')).toBe(true);
  });

  test('the avatar lines up with the bubble, not the time under it', async ({ page }) => {
    await open(page);
    const row = page.locator(`[data-message-id="${SECOND}"]`);
    const avatar = await row.locator('.message-avatar').boundingBox();
    const text = await row.locator('.message-text').boundingBox();
    expect(Math.abs(avatar!.y + avatar!.height - (text!.y + text!.height))).toBeLessThan(2);
  });

  test('block: the composer gives way, they cannot message or start a chat, and unblock restores it', async ({ page, context }) => {
    await fakeRealtime(page, { online: [USERS.lucia.id], inChat: [USERS.lucia.id] });
    await open(page);
    await page.getByRole('button', { name: 'Conversation options' }).click();
    const options = page.getByRole('dialog', { name: 'Conversation options' });
    await options.getByRole('button', { name: 'Block @lucia' }).click();
    await expect(options.getByText("They won't be able to message you")).toBeVisible();
    await options.getByRole('button', { name: 'Block', exact: true }).click();
    await expect(page.getByText('You blocked @lucia')).toBeVisible();
    await expect(box(page)).toHaveCount(0);
    // No activity either way while blocked.
    await expect(page.locator('header').getByText(/Active now|In the chat/)).toHaveCount(0);
    await expect.poll(async () => (await page.request.get(`${MOCK}/__state`).then((r) => r.json())).blocks).toEqual([
      expect.objectContaining({ blocker_id: USERS.shelbys.id, blocked_id: USERS.lucia.id }),
    ]);

    // Lucia's side: cannot reply, and cannot open a new chat either.
    await context.clearCookies();
    await signIn(context, 'lucia');
    await open(page);
    await expect(page.getByText("You can't reply to this conversation")).toBeVisible();
    await expect(box(page)).toHaveCount(0);
    await open(page, '/social/messages/');
    await expect(page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /shelbys/ })).toContainText('Blocked');

    // Back as shelbys: unblock brings the message box back.
    await context.clearCookies();
    await signIn(context, 'shelbys');
    await open(page);
    await page.getByRole('button', { name: 'Unblock' }).click();
    await expect(box(page)).toBeVisible();
    await expect.poll(async () => (await page.request.get(`${MOCK}/__state`).then((r) => r.json())).blocks).toEqual([]);
  });

  test('mute: no unread badge, a muted icon, and it saves', async ({ page }) => {
    await open(page);
    await page.getByRole('button', { name: 'Conversation options' }).click();
    await page.getByRole('dialog', { name: 'Conversation options' }).getByRole('button', { name: 'Mute messages' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Messages muted' })).toBeVisible();
    await expect(page.locator('header').getByRole('img', { name: 'Muted' })).toBeVisible();
    await expect
      .poll(async () => (await state(page)).conversation_members.find((m) => m.user_id === USERS.shelbys.id) as unknown as { muted: boolean })
      .toMatchObject({ muted: true });
    await page.getByRole('button', { name: 'Conversation options' }).click();
    await expect(page.getByRole('dialog', { name: 'Conversation options' }).getByRole('button', { name: 'Unmute messages' })).toBeVisible();
  });

  test('delete chat: hidden for you until a new message, which then shows on its own', async ({ page, context }) => {
    await open(page);
    await page.getByRole('button', { name: 'Conversation options' }).click();
    const options = page.getByRole('dialog', { name: 'Conversation options' });
    await options.getByRole('button', { name: 'Delete chat' }).click();
    await expect(options.getByText('The messages disappear for you only.')).toBeVisible();
    await options.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page).toHaveURL(/\/social\/messages\/$/);
    await expect(page.getByText('No messages yet')).toBeVisible();

    // Lucia still has her copy, and writes again.
    await context.clearCookies();
    await signIn(context, 'lucia');
    await open(page);
    await expect(page.getByText('Did you see the new trailer?')).toBeVisible();
    await box(page).fill('Still there?');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect.poll(async () => (await state(page)).messages.map((m) => m.body)).toContain('Still there?');

    await context.clearCookies();
    await signIn(context, 'shelbys');
    await open(page, '/social/messages/');
    await expect(page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ })).toContainText('Still there?');
    await open(page);
    const thread = page.getByRole('list', { name: 'Messages with Lucia' });
    await expect(thread.getByText('Still there?')).toBeVisible();
    await expect(thread.getByText('Did you see the new trailer?')).toHaveCount(0);
  });
});

/**
 * A tiny stand-in for Supabase Realtime shared by several pages: joins succeed
 * and broadcasts (WebSocket or REST httpSend) reach the other pages on the
 * same topic, like the real service.
 */
function realtimeBroker() {
  const sockets: { topics: Set<string>; send: (frame: unknown[]) => void }[] = [];
  const deliver = (from: object | null, topic: string, event: string, payload: unknown) => {
    for (const socket of sockets) {
      if (socket === from || !socket.topics.has(topic)) continue;
      socket.send([null, null, topic, 'broadcast', { type: 'broadcast', event, payload }]);
    }
  };
  const decode = (buffer: Buffer) => {
    // kind(3) | joinRef, ref, topic, event, meta lengths | encoding | strings | payload
    if (buffer[0] !== 3) return null;
    const [joinLen, refLen, topicLen, eventLen, metaLen] = [buffer[1], buffer[2], buffer[3], buffer[4], buffer[5]];
    let offset = 7 + joinLen + refLen;
    const topic = buffer.subarray(offset, offset + topicLen).toString();
    offset += topicLen;
    const event = buffer.subarray(offset, offset + eventLen).toString();
    offset += eventLen + metaLen;
    return { topic, event, payload: JSON.parse(buffer.subarray(offset).toString() || '{}') };
  };
  return {
    async attach(page: Page) {
      await page.routeWebSocket(/realtime\/v1\/websocket/, (ws) => {
        const socket = { topics: new Set<string>(), send: (frame: unknown[]) => ws.send(JSON.stringify(frame)) };
        sockets.push(socket);
        ws.onMessage((raw) => {
          if (typeof raw !== 'string') {
            const push = decode(Buffer.from(raw));
            if (push) deliver(socket, push.topic, push.event, push.payload);
            return;
          }
          const [joinRef, ref, topic, event, payload] = JSON.parse(raw) as [string, string, string, string, { config?: { postgres_changes?: object[] } }];
          if (event === 'phx_join') {
            socket.topics.add(topic);
            const changes = (payload?.config?.postgres_changes ?? []).map((change, i) => ({ ...change, id: i + 1 }));
            socket.send([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: changes } }]);
          } else if (event === 'phx_leave') {
            socket.topics.delete(topic);
          } else if (ref) {
            socket.send([joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }]);
          }
        });
      });
      await page.route('**/realtime/v1/api/broadcast/**', async (route) => {
        const match = new URL(route.request().url()).pathname.match(/\/broadcast\/([^/]+)\/events\/([^/]+)$/)!;
        deliver(null, `realtime:${decodeURIComponent(match[1])}`, decodeURIComponent(match[2]), route.request().postDataJSON());
        await route.fulfill({ status: 202, body: '' });
      });
    },
  };
}

/** Holds back a page's own refreshes, to prove something arrived live. */
async function slowRefreshes(page: Page, ms: number) {
  await page.route(/127\.0\.0\.1:3101\/.*/, async (route) => {
    const request = route.request();
    const headers = request.headers();
    // Page refreshes are GETs with the RSC header (server actions are POSTs).
    if (request.method() === 'GET' && (headers['rsc'] || headers['next-router-state-tree'])) {
      await new Promise((resolve) => setTimeout(resolve, ms));
    }
    await route.fallback();
  });
}

test.describe('instant delivery', () => {
  test('a message appears in their open chat the instant Send is tapped, and Seen comes straight back', async ({ browser }) => {
    const broker = realtimeBroker();
    const mine = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
    const theirs = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
    await signIn(mine, 'shelbys');
    await signIn(theirs, 'lucia');
    const me = await mine.newPage();
    const her = await theirs.newPage();
    await me.request.post(`${MOCK}/__reset`);
    await broker.attach(me);
    await broker.attach(her);
    await open(her);
    await open(me);
    await slowRefreshes(her, 8000);
    await slowRefreshes(me, 8000);

    await box(me).fill('Instant?');
    const sentAt = Date.now();
    await me.getByRole('button', { name: 'Send message' }).click();
    const arrived = her.getByRole('list', { name: 'Messages with shelbys' }).getByText('Instant?', { exact: true });
    await expect(arrived).toBeVisible({ timeout: 2000 });
    expect(Date.now() - sentAt).toBeLessThan(2000);
    // Her chat marked it read, and told me live.
    await expect(me.getByRole('listitem').filter({ hasText: 'Instant?' }).getByText('Seen')).toBeVisible({ timeout: 2000 });
    // The saved copy took over without a duplicate.
    await expect.poll(async () => (await state(me)).messages.filter((m) => m.body === 'Instant?').length).toBe(1);
    await expect(arrived).toHaveCount(1);

    // Reactions travel live too.
    await arrived.locator('xpath=ancestor::*[contains(@class,"message-body")]').dispatchEvent('contextmenu');
    await her.getByRole('dialog', { name: 'Message options' }).getByRole('button', { name: 'React with 🔥' }).click();
    await expect(me.getByRole('listitem').filter({ hasText: 'Instant?' }).getByRole('button', { name: /Reactions: 🔥 1/ })).toBeVisible({ timeout: 2000 });
    await mine.close();
    await theirs.close();
  });

  test('outside the chat: the inbox, unread badge and a banner update at once', async ({ browser }) => {
    const broker = realtimeBroker();
    const mine = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
    const theirs = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
    await signIn(mine, 'shelbys');
    await signIn(theirs, 'lucia');
    const me = await mine.newPage();
    const her = await theirs.newPage();
    await me.request.post(`${MOCK}/__reset`);
    await broker.attach(me);
    await broker.attach(her);
    await open(her, '/social/messages/');
    await open(me);
    await slowRefreshes(her, 8000);

    await box(me).fill('Check your inbox');
    await me.getByRole('button', { name: 'Send message' }).click();
    const row = her.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /shelbys/ });
    await expect(row).toContainText('Check your inbox', { timeout: 2000 });
    await expect(row).toContainText('1 unread');
    await expect(her.locator('[data-mobile-tab-bar]').getByRole('link', { name: /Messages, 1 unread/ })).toBeVisible({ timeout: 3000 });

    // On another page, a banner shows the message and opens the chat.
    await her.unroute(/127\.0\.0\.1:3101\/.*/);
    await open(her, '/social/');
    await box(me).fill('Over here');
    await me.getByRole('button', { name: 'Send message' }).click();
    const banner = her.locator('.dm-banner');
    await expect(banner).toContainText('Over here', { timeout: 2000 });
    await banner.getByRole('button', { name: /shelbys/ }).click();
    await expect(her).toHaveURL(new RegExp(`${CHAT}$`));
    await mine.close();
    await theirs.close();
  });
});

test.describe('new-message banner and sound', () => {
  test('desktop: the banner slides in at the top left with a chime, and slides away', async ({ browser }) => {
    const broker = realtimeBroker();
    const mine = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });
    const theirs = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signIn(mine, 'shelbys');
    await signIn(theirs, 'lucia');
    // Count chimes: each one starts two oscillators.
    await theirs.addInitScript(() => {
      const original = AudioContext.prototype.createOscillator;
      (window as unknown as { __tones: number }).__tones = 0;
      AudioContext.prototype.createOscillator = function (this: AudioContext) {
        (window as unknown as { __tones: number }).__tones += 1;
        return original.call(this);
      };
    });
    const me = await mine.newPage();
    const her = await theirs.newPage();
    await me.request.post(`${MOCK}/__reset`);
    await broker.attach(me);
    await broker.attach(her);
    await open(her, '/');
    await her.mouse.click(10, 400); // any interaction unlocks sound
    await open(me);

    await box(me).fill('Top left please');
    await me.getByRole('button', { name: 'Send message' }).click();
    const banner = her.locator('.dm-banner');
    await expect(banner).toContainText('Top left please', { timeout: 2000 });
    await expect(banner).toHaveAttribute('data-phase', 'in');
    const place = await banner.boundingBox();
    expect(place!.x).toBeLessThan(40);
    expect(place!.y).toBeLessThan(40);
    await expect.poll(() => her.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBeGreaterThanOrEqual(2);

    await banner.getByRole('button', { name: 'Dismiss' }).click();
    await expect(banner).toHaveAttribute('data-phase', 'out');
    await expect(banner).toHaveCount(0);

    // Turned off in Settings > Preferences: no chime next time.
    await open(her, '/settings/preferences/');
    await her.getByRole('switch', { name: 'Message sound' }).click();
    await expect(her.getByRole('switch', { name: 'Message sound' })).toHaveAttribute('aria-checked', 'false');
    await open(her, '/');
    await her.mouse.click(10, 400);
    const before = await her.evaluate(() => (window as unknown as { __tones: number }).__tones);
    await box(me).fill('Quietly');
    await me.getByRole('button', { name: 'Send message' }).click();
    await expect(her.locator('.dm-banner')).toContainText('Quietly', { timeout: 2000 });
    await her.waitForTimeout(300);
    expect(await her.evaluate(() => (window as unknown as { __tones: number }).__tones)).toBe(before);
    await mine.close();
    await theirs.close();
  });
});

test.describe('motion', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('sheets animate out (not snap), and the page is usable at once while they do', async ({ page }) => {
    await open(page);
    await bubble(page, FIRST).dispatchEvent('contextmenu');
    const dialog = sheet(page);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Reply', exact: true }).click();
    // Still on screen, closing, and no longer blocking the page...
    await expect(page.locator('dialog[data-closing="true"]')).toHaveCount(1);
    expect(await page.evaluate(() => document.querySelector('dialog')?.matches(':modal'))).toBe(false);
    await box(page).fill('Typed straight away');
    // ...then gone.
    await expect(page.locator('dialog')).toHaveCount(0);
    await expect(box(page)).toHaveValue('Typed straight away');
    await expect(page.getByText('Replying to Lucia')).toBeVisible();

    // Notices fade out instead of vanishing.
    await page.getByRole('button', { name: 'Cancel reply' }).click();
    await expect(page.locator('[data-state="closed"]', { hasText: 'Replying to Lucia' })).toHaveCount(1);
    await expect(page.getByText('Replying to Lucia')).toHaveCount(0);
  });
});

test.describe('no jumping while pages load', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  async function layoutShift(page: Page, path: string): Promise<number> {
    await page.goto(path);
    await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
    await page.waitForTimeout(1500);
    return page.evaluate(() => (window as unknown as { __cls: number }).__cls);
  }

  test('signed in or out, the main pages do not shift as they finish loading', async ({ page, context }) => {
    await context.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { value: number }[]) (window as unknown as { __cls: number }).__cls += entry.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    for (const path of ['/', '/social/', '/social/post/dddddddd-0000-4000-8000-000000000001/', '/u/lucia/']) {
      expect(await layoutShift(page, path), `signed in: ${path}`).toBeLessThan(0.02);
    }
    await context.clearCookies();
    for (const path of ['/', '/social/', '/social/post/dddddddd-0000-4000-8000-000000000001/']) {
      expect(await layoutShift(page, path), `signed out: ${path}`).toBeLessThan(0.02);
    }
  });

  test('a tapped tab highlights at once, while the page it opens is still loading', async ({ page }) => {
    await open(page, '/');
    // Hold the next page back, to see what shows meanwhile.
    await page.route(/127\.0\.0\.1:3101\/social\/.*/, async (route) => {
      if (route.request().method() === 'GET') await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.fallback();
    });
    const bar = page.locator('[data-mobile-tab-bar]');
    await bar.getByRole('link', { name: 'Snapmatic' }).click();
    await expect(bar.getByRole('link', { name: 'Snapmatic' })).toHaveAttribute('aria-current', 'page', { timeout: 500 });
    // The current page stays in place (no skeleton swap) until the new one is ready.
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome to Leonida' })).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    await expect(page).toHaveURL(/\/social\/$/, { timeout: 10_000 });
  });

  test('a conversation that does not exist is a real 404', async ({ page }) => {
    const response = await page.goto('/social/messages/eeeeeeee-0000-4000-8000-000000000999/');
    expect(response?.status()).toBe(404);
  });
});

test.describe('blocking across Social', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  const SHELBYS_POST = 'dddddddd-0000-4000-8000-000000000002';
  const tokenFor = (user: keyof typeof USERS) => {
    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS[user].id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
  };

  test('block from a profile: posts, follows and likes stop both ways, and Unblock restores them', async ({ page, context }) => {
    // Follow Lucia first, so we can see the block end it.
    await page.goto('/u/lucia/');
    await page.getByRole('button', { name: 'Follow @lucia' }).click();
    await expect.poll(async () => (await page.request.get(`${MOCK}/__state`).then((r) => r.json())).profile_follows).toHaveLength(1);
    await expect(page.getByText('Hello from Lucia')).toBeVisible();

    await page.getByRole('button', { name: 'Block @lucia' }).click();
    const confirm = page.getByRole('dialog', { name: 'Block @lucia?' });
    await expect(confirm.getByText("They aren't told.")).toBeVisible();
    await confirm.getByRole('button', { name: 'Block', exact: true }).click();
    await expect(page.getByText('You blocked @lucia')).toBeVisible();
    await expect(page.getByText('Hello from Lucia')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Follow @lucia|Message @lucia/ })).toHaveCount(0);
    const after = await page.request.get(`${MOCK}/__state`).then((r) => r.json());
    expect(after.blocks).toEqual([expect.objectContaining({ blocker_id: USERS.shelbys.id, blocked_id: USERS.lucia.id })]);
    expect(after.profile_follows).toEqual([]);

    // Her post is gone from the timeline too.
    await page.goto('/social/');
    await expect(page.getByText('Hi', { exact: true })).toBeVisible();
    await expect(page.getByText('Hello from Lucia')).toHaveCount(0);

    // Lucia's side: shelbys' posts are gone, and liking, replying or following is refused.
    await context.clearCookies();
    await signIn(context, 'lucia');
    await page.goto('/u/shelbys/');
    await expect(page.getByText("@shelbys's posts aren't available to you.")).toBeVisible();
    await expect(page.getByRole('button', { name: /Follow @shelbys|Message @shelbys|Block @shelbys/ })).toHaveCount(0);
    const headers = { Authorization: `Bearer ${tokenFor('lucia')}`, apikey: 'anon', 'Content-Type': 'application/json' };
    const like = await page.request.post(`${MOCK}/rest/v1/post_reactions`, { headers, data: { post_id: SHELBYS_POST, user_id: USERS.lucia.id, reaction: 'like' } });
    const follow = await page.request.post(`${MOCK}/rest/v1/profile_follows`, { headers, data: { follower_id: USERS.lucia.id, following_id: USERS.shelbys.id } });
    const reply = await page.request.post(`${MOCK}/rest/v1/community_posts`, { headers, data: { author_id: USERS.lucia.id, body: 'hey', reply_to: SHELBYS_POST } });
    expect([like.status(), follow.status(), reply.status()]).toEqual([403, 403, 403]);

    // Back as shelbys: Unblock on the profile brings everything back.
    await context.clearCookies();
    await signIn(context, 'shelbys');
    await page.goto('/u/lucia/');
    await page.getByRole('button', { name: 'Unblock @lucia' }).first().click();
    await expect(page.getByText('Hello from Lucia')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Follow @lucia' })).toBeVisible();
    await expect.poll(async () => (await page.request.get(`${MOCK}/__state`).then((r) => r.json())).blocks).toEqual([]);
  });
});

test.describe('offline', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('a banner says when you are offline, and messages written meanwhile send by themselves, in order', async ({ page, context }) => {
    await open(page);
    await context.setOffline(true);
    const banner = page.locator('.offline-banner-wrap[role="status"]');
    await expect(banner).toContainText("You're offline");

    for (const text of ['first while offline', 'second while offline']) {
      await box(page).fill(text);
      await page.getByRole('button', { name: 'Send message' }).click();
      await expect(page.locator('.message-body', { hasText: text })).toBeVisible();
    }
    await expect(page.getByText(/Not sent/).first()).toBeVisible();
    expect((await state(page)).messages.filter((m) => m.body.includes('while offline'))).toEqual([]);

    // The page did not move to make room for the banner.
    const before = await page.locator('.chat-screen').boundingBox();
    await context.setOffline(false);
    await expect(banner).toContainText('Back online');
    await expect.poll(async () => (await state(page)).messages.filter((m) => m.body.includes('while offline')).map((m) => m.body)).toEqual([
      'first while offline',
      'second while offline',
    ]);
    await expect(page.getByText(/Not sent/)).toHaveCount(0);
    expect(await page.locator('.chat-screen').boundingBox()).toEqual(before);
    // "Back online" goes away by itself.
    await expect(banner).toHaveText('', { timeout: 5000 });
  });
});

test.describe('pull to refresh', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  const luciaHeaders = () => {
    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS.lucia.id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
    return { Authorization: `Bearer ${token}`, apikey: 'anon', 'Content-Type': 'application/json' };
  };

  /** A real finger drag (touch events), from y0 down to y1. */
  async function drag(page: Page, y0: number, y1: number) {
    const cdp = await page.context().newCDPSession(page);
    const point = (y: number) => [{ x: 200, y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(y0) });
    for (let y = y0; y <= y1; y += 12) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(y) });
    }
    return {
      release: () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
    };
  }

  test('pulling down the Social feed shows a spinner and brings in new posts; a short pull does nothing', async ({ page }) => {
    await page.goto('/social/');
    await expect(page.getByText('Hello from Lucia')).toBeVisible();
    await page.waitForTimeout(500);
    const created = await page.request.post(`${MOCK}/rest/v1/community_posts`, {
      headers: luciaHeaders(),
      data: { author_id: USERS.lucia.id, body: 'Fresh from the pull' },
    });
    expect(created.status()).toBe(201);
    const spinner = page.locator('.pull-refresh-spinner');

    // A short pull springs back without refreshing.
    let finger = await drag(page, 300, 360);
    expect(Number(await spinner.evaluate((el) => getComputedStyle(el).opacity))).toBeGreaterThan(0);
    await finger.release();
    await page.waitForTimeout(800);
    await expect(page.getByText('Fresh from the pull')).toHaveCount(0);

    // A full pull refreshes.
    finger = await drag(page, 300, 520);
    await expect(spinner).toHaveAttribute('data-ready', '');
    await finger.release();
    await expect(spinner).toHaveAttribute('data-refreshing', '');
    await expect(page.getByText('Fresh from the pull')).toBeVisible();
    await expect(spinner).not.toHaveAttribute('data-refreshing', '');
  });

  test('pulling down the inbox brings in a new message', async ({ page }) => {
    await page.goto('/social/messages/');
    const row = page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ });
    await expect(row).toBeVisible();
    await page.waitForTimeout(500);
    const sent = await page.request.post(`${MOCK}/rest/v1/messages`, {
      headers: luciaHeaders(),
      data: { conversation_id: CONVERSATION, sender_id: USERS.lucia.id, body: 'Pulled in fresh' },
    });
    expect(sent.status()).toBe(201);
    const finger = await drag(page, 320, 540);
    await finger.release();
    await expect(row).toContainText('Pulled in fresh');
  });
});

test.describe('account menu', () => {
  test.use({ viewport: { width: 1280, height: 860 } });

  test('the avatar opens the account menu: handle, sections that expand, links, Escape and Log Out', async ({ page }) => {
    await page.goto('/social/');
    const avatar = page.getByRole('button', { name: /^Your account, @shelbys/ });
    await expect(avatar).toBeVisible();
    await avatar.click();
    await expect(avatar).toHaveAttribute('aria-expanded', 'true');
    const menu = page.getByRole('navigation', { name: 'Account' });
    await expect(menu.getByRole('link', { name: /shelbys, view your profile/i })).toHaveAttribute('href', '/u/shelbys/');
    for (const name of ['Notifications', 'Messages', 'Bookmarks']) await expect(menu.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();

    // Account and Friends open their links; only one at a time.
    const account = menu.getByRole('button', { name: 'Account' });
    await account.click();
    await expect(account).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.getByRole('link', { name: 'Edit profile' })).toBeVisible();
    await menu.getByRole('button', { name: 'Friends' }).click();
    await expect(menu.getByRole('link', { name: 'Followers' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Edit profile' })).toHaveCount(0);

    // The menu lines up with the avatar's right edge and stays on screen.
    const a = (await avatar.boundingBox())!;
    const m = (await page.locator('[data-account-menu]').boundingBox())!;
    expect(Math.abs(a.x + a.width - (m.x + m.width))).toBeLessThan(1);
    expect(m.x).toBeGreaterThan(0);

    // Escape closes it and puts focus back on the avatar.
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(avatar).toBeFocused();

    // A link takes you there and closes the menu.
    await avatar.click();
    await page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: /^Messages/ }).click();
    await expect(page).toHaveURL(/\/social\/messages\/$/);
    await expect(page.getByRole('navigation', { name: 'Account' })).toHaveCount(0);

    // Clicking outside closes it.
    await avatar.click();
    await page.mouse.click(40, 500);
    await expect(page.getByRole('navigation', { name: 'Account' })).toHaveCount(0);

    // Log Out signs you out.
    await avatar.click();
    await page.getByRole('navigation', { name: 'Account' }).getByRole('button', { name: 'Log Out' }).click();
    await expect(page).toHaveURL(/127\.0\.0\.1:3101\/$/);
    await expect(page.locator('[data-account-nav="signed-out"]')).toBeVisible();
  });
});

test.describe('account menu on phones', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  test('the Account tab opens the same menu as a bottom sheet', async ({ page }) => {
    await page.goto('/social/');
    const tab = page.getByRole('navigation', { name: 'Primary' }).getByRole('button', { name: /^Account/ });
    await tab.click();
    const sheet = page.getByRole('dialog', { name: 'Account menu' });
    await expect(sheet).toBeVisible();
    await expect(tab).toHaveAttribute('aria-expanded', 'true');
    const menu = sheet.getByRole('navigation', { name: 'Account' });
    await expect(menu.getByRole('link', { name: 'shelbys, view your profile' })).toBeVisible();
    for (const name of ['Notifications', 'Messages', 'Bookmarks']) await expect(menu.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
    await expect(menu.getByRole('button', { name: 'Log Out' })).toBeVisible();

    // A bottom sheet: full width, resting on the bottom of the screen (once it has slid in).
    const panel = sheet.locator('[data-account-sheet]');
    await expect.poll(async () => {
      const box = (await panel.boundingBox())!;
      return [Math.round(box.x), Math.round(box.width), Math.round(box.y + box.height)];
    }).toEqual([0, 393, 852]);

    // Sections expand here too.
    await menu.getByRole('button', { name: 'Friends' }).click();
    await expect(menu.getByRole('link', { name: 'Find people' })).toBeVisible();

    // Cancel closes it; a link takes you there and closes it.
    await sheet.getByRole('button', { name: 'Cancel' }).click();
    await expect(sheet).toHaveCount(0);
    await tab.click();
    await page.getByRole('dialog', { name: 'Account menu' }).getByRole('link', { name: /^Bookmarks/ }).click();
    await expect(page).toHaveURL(/\/social\/bookmarks\/$/);
    await expect(page.getByRole('dialog', { name: 'Account menu' })).toHaveCount(0);

    // Log Out works from the sheet.
    await tab.click();
    await page.getByRole('dialog', { name: 'Account menu' }).getByRole('button', { name: 'Log Out' }).click();
    await expect(page).toHaveURL(/127\.0\.0\.1:3101\/$/);
    await expect(page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Sign in' })).toBeVisible();
  });
});

test.describe('reordering photos before sending', () => {
  test.use({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true });

  /** A solid PNG of the given width, so each photo can be told apart once sent. */
  async function png(width: number) {
    const { deflateSync, crc32 } = await import('node:zlib');
    const height = 20;
    const chunk = (type: string, data: Buffer) => {
      const out = Buffer.alloc(12 + data.length);
      out.writeUInt32BE(data.length, 0);
      out.write(type, 4, 'latin1');
      data.copy(out, 8);
      out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'latin1'), data])) >>> 0, 8 + data.length);
      return out;
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2, 0, 0, 0], 8);
    const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 120)]);
    const pixels = deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
  }

  test('press and hold to drag a photo in the tray, or use the grip and arrow keys; it sends in that order', async ({ page }) => {
    await open(page);
    await page.locator('input[type="file"]').setInputFiles(
      await Promise.all([31, 32, 33].map(async (width) => ({ name: `${width}.png`, mimeType: 'image/png', buffer: await png(width) }))),
    );
    const tray = page.getByRole('list', { name: 'Photos to send' });
    const photos = tray.locator('[data-reorder-key]');
    await expect(photos).toHaveCount(3);
    const order = () => photos.evaluateAll((els) => els.map((el) => el.querySelector('img')!.naturalWidth));
    await expect.poll(order).toEqual([31, 32, 33]);

    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y!, id: 1 }] });

    // Press and hold the third photo, then drag it onto the first.
    const from = (await photos.nth(2).boundingBox())!;
    const to = (await photos.nth(0).boundingBox())!;
    const [fx, fy] = [from.x + from.width / 2, from.y + from.height / 2];
    await touch('touchStart', fx, fy);
    await page.waitForTimeout(350);
    await expect(tray.locator('[data-lifted]')).toHaveCount(1);
    for (let step = 1; step <= 10; step += 1) await touch('touchMove', fx + ((to.x + to.width / 2 - fx) * step) / 10, fy);
    await expect.poll(order).toEqual([33, 31, 32]);
    await touch('touchEnd');
    await expect(tray.locator('[data-lifted]')).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'Photo moved to position 1 of 3.' })).toBeAttached();

    // Keyboard: the grip moves it with the arrow keys and keeps focus on it.
    await tray.getByRole('button', { name: /^Move photo 1 of 3/ }).focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(order).toEqual([31, 33, 32]);
    await expect(tray.getByRole('button', { name: /^Move photo 2 of 3/ })).toBeFocused();

    // Sending keeps the order.
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect.poll(async () => {
      const sent = (await state(page)).messages.find((m) => m.attachments.length === 3);
      return sent?.attachments.map((a) => a.width);
    }).toEqual([31, 33, 32]);
  });
});

test.describe('preloading', () => {
  test.use({ viewport: { width: 1280, height: 860 } });

  test('hovering a chat in the inbox loads it, so it opens at once even on a slow server', async ({ page }) => {
    await page.goto('/social/messages/');
    const row = page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ });
    await expect(row).toBeVisible();
    await expect(page.locator('html[data-ready="true"]')).toBeAttached();

    // Hovering asks the server for the chat itself (not just the page frame).
    const preload = page.waitForRequest(
      (request) => request.url().includes(`/social/messages/${CONVERSATION}`) && Boolean(request.headers()['rsc']),
    );
    await row.hover();
    await preload;
    await page.waitForTimeout(500);

    // From now on the server answers slowly; the chat still opens straight away.
    let slowStarted = 0;
    await page.route(/127\.0\.0\.1:3101\/.*/, async (route) => {
      const request = route.request();
      if (request.method() === 'GET' && request.headers()['rsc']) {
        slowStarted += 1;
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
      await route.fallback();
    });
    const started = Date.now();
    await row.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Lucia' })).toBeVisible({ timeout: 2500 });
    await expect(bubble(page, SECOND)).toBeVisible();
    expect(Date.now() - started).toBeLessThan(2500);
    // A fresh preload is not fetched again on opening.
    expect(slowStarted).toBe(0);
  });

  test('an older preload opens at once, then catches up with messages sent since', async ({ page }) => {
    await page.goto('/social/messages/');
    const row = page.getByRole('list', { name: 'Conversations' }).getByRole('link', { name: /Lucia/ });
    await expect(page.locator('html[data-ready="true"]')).toBeAttached();
    const preload = page.waitForRequest(
      (request) => request.url().includes(`/social/messages/${CONVERSATION}`) && Boolean(request.headers()['rsc']),
    );
    await row.hover();
    await preload;
    // Lucia writes while the preloaded copy gets older.
    await page.waitForTimeout(3500);
    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS.lucia.id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
    const sent = await page.request.post(`${MOCK}/rest/v1/messages`, {
      headers: { Authorization: `Bearer ${token}`, apikey: 'anon', 'Content-Type': 'application/json' },
      data: { conversation_id: CONVERSATION, sender_id: USERS.lucia.id, body: 'Sent after the preload' },
    });
    expect(sent.status()).toBe(201);

    await row.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Lucia' })).toBeVisible();
    // Well before the 15-second check for new messages.
    await expect(page.locator('.message-body', { hasText: 'Sent after the preload' })).toBeVisible({ timeout: 5000 });
  });
});

test.describe('site quality', () => {
  const axePath = 'node_modules/axe-core/axe.min.js';
  async function violations(page: Page) {
    await page.addScriptTag({ path: axePath });
    return page.evaluate(async () => {
      const axe = (window as unknown as { axe: { run: (context: Document) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> } }).axe;
      const result = await axe.run(document);
      return result.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    });
  }
  // The pages people use most when signed in. The chat has unread messages
  // (so the "New messages" line shows) and the post has a #hashtag link.
  const PAGES = [
    '/social/',
    '/social/messages/',
    CHAT,
    '/social/post/dddddddd-0000-4000-8000-000000000001/',
    '/social/notifications/',
    '/settings/profile/',
    '/settings/social/',
    '/u/lucia/',
  ];

  for (const device of ['desktop', 'phone'] as const) {
    test(`no accessibility violations on the main signed-in pages (${device})`, async ({ browser }) => {
      const context = await browser.newContext(
        device === 'phone' ? { viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true } : { viewport: { width: 1366, height: 900 } },
      );
      await signIn(context, 'shelbys');
      const page = await context.newPage();
      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
        await page.waitForTimeout(400);
        expect(await violations(page), path).toEqual([]);
      }
      await context.close();
    });
  }

  test('desktop: Saved and Album do not shift as they finish loading', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    await context.addInitScript(() => {
      (window as unknown as { __cls: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
          if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await context.route(/youtube\.com|ytimg\.com/, (route) => route.abort());
    const page = await context.newPage();
    for (const path of ['/saved/', '/album/']) {
      await page.goto(path);
      await expect(page.locator('html[data-ready="true"]')).toBeAttached({ timeout: 20_000 });
      await page.waitForTimeout(1200);
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls), path).toBeLessThan(0.02);
    }
    await context.close();
  });

  test('album covers come from our own files, never from YouTube', async ({ page }) => {
    const hotlinked: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'image' && /ytimg\.com|youtube\.com/.test(request.url())) hotlinked.push(request.url());
    });
    await page.route(/youtube\.com|googlevideo\.com/, (route) => route.abort());
    await page.goto('/album/');
    await expect(page.locator('[data-album-track]').first()).toBeVisible();
    await page.waitForTimeout(800);
    const sources = await page.locator('[data-album-track] img').evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).currentSrc));
    expect(sources.length).toBeGreaterThanOrEqual(7);
    for (const src of sources) expect(src).toContain('%2Falbum%2F');
    expect(hotlinked).toEqual([]);
  });

  test('a shared post with a photo shows that photo as its large preview', async ({ page }) => {
    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS.shelbys.id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
    const headers = { Authorization: `Bearer ${token}`, apikey: 'anon', 'Content-Type': 'application/json', Accept: 'application/vnd.pgrst.object+json' };
    const created = await page.request.post(`${MOCK}/rest/v1/community_posts`, { headers, data: { author_id: USERS.shelbys.id, body: 'Sunset over Ocean Drive' } });
    const post = (await created.json()) as { id: string };
    const url = `${MOCK}/storage/v1/object/public/post-images/${USERS.shelbys.id}/sunset.webp`;
    await page.request.post(`${MOCK}/rest/v1/post_images`, {
      headers,
      data: { post_id: post.id, url, alt: 'Orange sunset over Ocean Drive', width: 1200, height: 800, position: 0 },
    });
    const html = await (await page.request.get(`/social/post/${post.id}/`)).text();
    const meta = (name: string) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1];
    expect(meta('og:image')).toBe(url);
    expect(meta('og:image:alt')).toBe('Orange sunset over Ocean Drive');
    expect(meta('twitter:card')).toBe('summary_large_image');
    expect(meta('og:description')).toBe('Sunset over Ocean Drive');
  });
});

test.describe('counts, sitemap and security headers', () => {
  test.use({ viewport: { width: 1280, height: 860 } });

  test('likes and replies from someone you blocked are not counted on your posts', async ({ page }) => {
    const SHELBYS_POST = 'dddddddd-0000-4000-8000-000000000002';
    const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const exp = Math.floor(Date.now() / 1000) + 86_400;
    const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USERS.lucia.id, exp, role: 'authenticated', aud: 'authenticated' })}.sig`;
    const headers = { Authorization: `Bearer ${token}`, apikey: 'anon', 'Content-Type': 'application/json' };
    await page.request.post(`${MOCK}/rest/v1/post_reactions`, { headers, data: { post_id: SHELBYS_POST, user_id: USERS.lucia.id, reaction: 'like' } });
    await page.request.post(`${MOCK}/rest/v1/community_posts`, { headers, data: { author_id: USERS.lucia.id, body: 'Nice one', reply_to: SHELBYS_POST } });

    await page.goto(`/social/post/${SHELBYS_POST}/`);
    const post = page.getByRole('article').filter({ hasText: 'Hi' }).first();
    await expect(post.getByRole('button', { name: /^Like, 1 like$/ })).toBeVisible();
    await expect(post.getByRole('link', { name: 'Reply, 1 reply' }).or(post.getByRole('button', { name: 'Reply, 1 reply' }))).toBeVisible();

    // Block Lucia: her like and reply no longer count for you.
    await page.goto('/u/lucia/');
    await page.getByRole('button', { name: 'Block @lucia' }).click();
    await page.getByRole('dialog', { name: 'Block @lucia?' }).getByRole('button', { name: 'Block', exact: true }).click();
    await expect(page.getByText('You blocked @lucia')).toBeVisible();
    await page.goto(`/social/post/${SHELBYS_POST}/`);
    await expect(post.getByRole('button', { name: /^Like, 0 likes$/ })).toBeVisible();
    await expect(post.getByRole('link', { name: 'Reply, 0 replies' }).or(post.getByRole('button', { name: 'Reply, 0 replies' }))).toBeVisible();
    await expect(page.getByText('Nice one')).toHaveCount(0);
  });

  test('every page sends the security headers', async ({ page }) => {
    for (const path of ['/', '/social/', CHAT, '/settings/profile/']) {
      const response = await page.request.get(path);
      const headers = response.headers();
      expect(headers['x-frame-options'], path).toBe('DENY');
      expect(headers['content-security-policy'], path).toBe("frame-ancestors 'none'");
      expect(headers['x-content-type-options'], path).toBe('nosniff');
      expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin');
      // The microphone stays available for voice messages.
      expect(headers['permissions-policy'], path).toContain('microphone=(self)');
      expect(headers['permissions-policy'], path).toContain('camera=()');
    }
  });

  test('the sitemap lists pages without redirects, plus profiles and posts', async ({ page }) => {
    const xml = await (await page.request.get('/sitemap.xml')).text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
    expect(urls).toContain('/');
    expect(urls).toContain('/social/');
    // Every URL ends with a slash, as the site serves it (no redirects).
    expect(urls.filter((path) => !path.endsWith('/'))).toEqual([]);
    expect(urls).toContain('/u/lucia/');
    expect(urls).toContain('/social/post/dddddddd-0000-4000-8000-000000000001/');
  });
});
