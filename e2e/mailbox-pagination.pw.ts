import { expect, test } from '@playwright/test';
import { login, navigate } from './chat-helpers';

test('the inbox loads older messages while reading in split view', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'The split view requires a wide mailbox');
  const messages = Array.from({ length: 34 }, (_, index) => ({
    id: `1.${34 - index}`, from: 'sender@example.test', subject: `Message ${index + 1}`, date: '', unread: false,
  }));
  const pages: string[] = [];
  await page.route('**/api/mailbox/**', route => {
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
      pages.push(before);
      return route.fulfill({ json: { messages: before ? messages.slice(30) : messages.slice(0, 30),
        total: messages.length, next: before ? '' : messages[29].id } });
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
  await rows.first().click();
  const reader = page.locator('.mail-reader');
  await expect(reader).toContainText('Opened message');
  await page.locator('.mail-list').hover();
  await page.mouse.wheel(0, 3000);
  await expect(rows).toHaveCount(messages.length);
  await rows.last().scrollIntoViewIfNeeded();
  await expect(rows.last()).toBeInViewport();
  await expect(reader).toContainText('Opened message');
  expect(pages).toEqual(['', messages[29].id]);
});
