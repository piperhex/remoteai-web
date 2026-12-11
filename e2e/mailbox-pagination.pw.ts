import { expect, test } from '@playwright/test';
import { login, navigate } from './chat-helpers';

test('sending keeps the inbox interactive while the next list response is outstanding', async ({ page }) => {
  const account = { id: 'one', provider: 'gmail', email: 'reader@example.test' };
  const row = { id: '1.1', from: account.email, subject: 'Inbox message', date: '', unread: false };
  let sends = 0;
  let refreshStarted = false;
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/mailbox/**', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/unread')) return route.fulfill({ json: { counts: {} } });
    if (url.pathname.endsWith('/providers')) return route.fulfill({ json: { providers: ['gmail'] } });
    if (url.pathname.endsWith('/accounts')) return route.fulfill({ json: { accounts: [account] } });
    if (url.pathname.endsWith('/folders')) return route.fulfill({ json: { folders: [
      { id: 'INBOX', name: 'INBOX' }, { id: 'Sent', name: 'Sent', role: 'sent' },
    ] } });
    if (url.pathname.endsWith('/send')) { sends++; return route.fulfill({ status: 204 }); }
    if (url.pathname.endsWith('/messages/1.1')) return route.fulfill({ json: { ...row, body: 'Visible body' } });
    if (!url.pathname.endsWith('/messages')) return route.abort();
    const inbox = url.searchParams.get('folder') === 'INBOX';
    if (sends && inbox) { refreshStarted = true; await pending; }
    return route.fulfill({ json: { messages: inbox ? [row] : [], total: inbox ? 1 : 0, next: '' } });
  });
  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  const box = page.locator('.mailbox-page:visible');
  await expect(box.locator('.mail-list-footer').getByRole('status')).toHaveText('没有更多邮件了');
  const compose = box.getByRole('button', { name: '写邮件', exact: true });
  await compose.click();
  await box.locator('.mail-line-field input').first().fill(account.email);
  await box.locator('textarea').fill('Message to myself');
  await box.locator('button[type=submit]').click();
  try {
    await expect(box.locator('.mail-feedback.is-success')).toBeVisible();
    await expect.poll(() => refreshStarted).toBe(true);
    await expect(box.locator('.mail-list-footer').getByRole('status')).toHaveText('正在加载…');
    await expect(compose).toBeEnabled();
    await box.locator('.mail-row').click();
    await expect(box.locator('.mail-reader')).toContainText('Visible body');
    if (await page.locator('.mobile-tabbar').isVisible()) {
      await box.locator('.mail-heading button').first().click();
      await box.locator('.mail-folder-choice').click();
      await page.getByRole('radio', { name: '已发送邮件' }).click();
    } else await box.locator('.mail-folders').getByRole('button', { name: '已发送邮件' }).click();
    await expect(box.locator('.mail-empty-folder')).toBeVisible();
    await expect(box.locator('.mail-page-status')).toHaveCount(0);
    release();
    await expect(box.locator('.mail-row')).toHaveCount(0);
    expect(sends).toBe(1);
  } finally { release(); }
});

test('the inbox shows loading and end-of-list feedback when scrolling for older messages', async ({ page }, info) => {
  const splitView = info.project.name === 'desktop';
  // A fast scroll must start paging even if the browser has not delivered footer visibility yet.
  await page.addInitScript(() => {
    window.IntersectionObserver = class extends IntersectionObserver {
      override observe(target: Element) {
        if (!target.closest('.mail-list-footer')) super.observe(target);
      }
    };
  });
  const messages = Array.from({ length: 95 }, (_, index) => ({
    id: `1.${95 - index}`, from: 'sender@example.test', subject: `Message ${index + 1}`, date: '', unread: false,
  }));
  const pages: string[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/mailbox/**', async route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/unread')) return route.fulfill({ json: { counts: {} } });
    if (path.endsWith('/providers')) return route.fulfill({ json: { providers: ['gmail'] } });
    if (path.endsWith('/accounts')) return route.fulfill({ json: {
      accounts: [{ id: 'one', provider: 'gmail', email: 'reader@example.test' }],
    } });
    if (path.endsWith('/folders')) return route.fulfill({ json: { folders: [{ id: 'INBOX', name: 'INBOX' }] } });
    if (path.endsWith('/messages')) {
      const before = url.searchParams.get('before') ?? '';
      const offset = before ? messages.findIndex(item => item.id === before) + 1 : 0;
      // Keep the page unavailable through the automatic retry so the manual retry is exercised.
      const unavailable = offset === 60 && pages.filter(cursor => cursor === before).length < 2;
      pages.push(before);
      if (unavailable) return route.fulfill({ status: 503, json: { code: 'client.mail.unavailable' } });
      if (offset === 30) await pending;
      return route.fulfill({ json: { messages: messages.slice(offset, offset + 30), total: messages.length,
        next: offset + 30 < messages.length ? messages[offset + 29].id : '' } });
    }
    if (path.endsWith('/messages/' + messages[0].id)) {
      return route.fulfill({ json: { ...messages[0], body: 'Opened message' } });
    }
    return route.abort();
  });
  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  const rows = page.locator('.mail-row');
  await expect(rows).toHaveCount(30);
  const reader = page.locator('.mail-reader');
  if (splitView) {
    await rows.first().click();
    await expect(reader).toContainText('Opened message');
  }
  const footer = page.locator('.mail-list-footer');
  await expect(footer.getByRole('status')).toHaveCount(0);
  await page.locator('.mail-list').hover();
  await page.mouse.wheel(0, 3000);
  try {
    const loading = footer.getByRole('status');
    await expect(loading).toHaveText('正在加载更多邮件…');
    await expect(loading.locator('svg')).toBeInViewport();
    await expect(rows).toHaveCount(30);
  } finally { release(); }
  await expect(rows).toHaveCount(60);
  await footer.scrollIntoViewIfNeeded();
  await expect.poll(() => pages.length).toBe(4);
  const retry = footer.getByRole('button', { name: '加载更多邮件' });
  if (splitView) await retry.click();
  else await retry.tap();
  await expect(rows).toHaveCount(90);
  await footer.scrollIntoViewIfNeeded();
  await expect(rows).toHaveCount(messages.length);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toContainText('Message 95');
  await expect(rows.last()).toBeInViewport();
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByRole('status')).toHaveText('没有更多邮件了');
  await expect(footer.locator('svg')).toHaveCount(0);
  if (splitView) await expect(reader).toContainText('Opened message');
  expect(pages).toEqual(['', messages[29].id, messages[59].id, messages[59].id, messages[59].id, messages[89].id]);
});
