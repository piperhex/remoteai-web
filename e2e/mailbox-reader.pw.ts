import { expect, test } from '@playwright/test';
import { login, navigate } from './chat-helpers';

test('opens the reader while the body is pending and respects the latest selection', async ({ page }, info) => {
  const desktop = info.project.name === 'desktop';
  const rows = ['First letter', 'Second letter'].map((subject, index) => ({
    id: '1.' + (index + 1), from: 'editor@example.test', subject, unread: false, date: '',
  }));
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const bodies: string[] = [];
  await page.route('**/api/mailbox/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/unread')) return route.fulfill({ json: { counts: {} } });
    if (path.endsWith('/providers')) return route.fulfill({ json: { providers: ['gmail'] } });
    if (path.endsWith('/accounts')) return route.fulfill({ json: {
      accounts: [{ id: 'one', provider: 'gmail', email: 'reader@example.test' }],
    } });
    if (path.endsWith('/folders')) return route.fulfill({ json: { folders: [{ id: 'INBOX', name: 'INBOX' }] } });
    if (path.endsWith('/messages')) return route.fulfill({ json: { messages: rows, next: '' } });
    const row = rows.find(item => path.endsWith('/messages/' + item.id));
    if (!row) return route.abort();
    bodies.push(row.id);
    if (row === rows[1]) await pending;
    return route.fulfill({ json: { ...row, body: row.subject + ' body' } });
  });
  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  const box = page.locator('.mailbox-page:visible');
  const buttons = box.locator('.mail-row');
  const reader = box.locator('.mail-reader');
  const back = box.getByRole('button', { name: '返回', exact: true });
  if (desktop) {
    await expect(box.locator('.mail-heading')).toHaveCount(0);
    await expect(box.getByRole('heading', { level: 1 })).toHaveText('收件箱');
    await expect(box.getByRole('heading', { level: 1 })).toHaveCSS('cursor', 'default');
    await expect(buttons.first().locator('.mail-summary-subject')).toHaveCSS('user-select', 'none');
    await expect(buttons.first()).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    const sender = buttons.first().getByText(rows[0].from, { exact: true });
    await expect(sender).toHaveCSS('cursor', 'text');
    const bounds = await sender.boundingBox();
    if (!bounds) throw new Error('Sender is not visible');
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(bounds.x + 1, y);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width - 1, y, { steps: 8 });
    await page.mouse.up();
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(rows[0].from);
    await expect(reader).toHaveCount(0);
  }
  await buttons.first().click();
  await expect(reader).toContainText('First letter body');
  if (desktop) await expect(reader.locator('.mail-body')).toHaveCSS('user-select', 'text');
  await back.click();
  await expect(buttons.first()).toBeFocused();
  try {
    await buttons.last().click();
    await expect(reader).toBeVisible();
    await expect(reader).toHaveAttribute('role', 'status');
    await expect(reader).not.toContainText('First letter body');
    await expect.poll(() => bodies).toEqual(['1.1', '1.2']);
    if (desktop) {
      await expect(reader.getByRole('button', { name: '返回', exact: true })).toBeVisible();
      await expect(buttons.last()).toHaveAttribute('aria-current', 'true');
      await buttons.first().click();
    } else {
      await back.click();
      await expect(buttons.last()).toBeFocused();
    }
    const response = page.waitForResponse(resp => new URL(resp.url()).pathname.endsWith('/messages/1.2'));
    release();
    await (await response).finished();
    if (!desktop) {
      await expect(reader).toHaveCount(0);
      await buttons.first().click();
    }
    await expect(reader).toContainText('First letter body');
    expect(bodies).toEqual(['1.1', '1.2']);
  } finally { release(); }
});
