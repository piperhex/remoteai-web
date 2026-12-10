import { expect, test } from '@playwright/test';
import { login, navigate } from './chat-helpers';

test('the mailbox switcher opens below its trigger and keeps Add visible while scrolling', async ({ page }, info) => {
  const accounts = Array.from({ length: 24 }, (_, index) => ({
    id: String(index + 1), provider: 'gmail', email: `mail${index + 1}@example.test`,
  }));
  const lastAccount = accounts[accounts.length - 1];
  lastAccount.email = 'international-design-and-communications-team@example.test';
  await page.route('**/api/mailbox/**', route => {
    const endpoint = new URL(route.request().url()).pathname.split('/').pop();
    const responses: Record<string, unknown> = {
      unread: { counts: {} }, providers: { providers: ['gmail'] }, accounts: { accounts },
      folders: { folders: [{ id: 'INBOX', name: 'INBOX' }, { id: 'Sent', name: 'Sent', role: 'sent' }] },
      messages: { messages: [], next: '', total: 0 },
    };
    return endpoint && responses[endpoint] ? route.fulfill({ json: responses[endpoint] }) : route.abort();
  });
  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  const mailbox = page.locator('.mailbox-page:visible');
  const trigger = mailbox.getByRole('button', { name: '我的邮箱', exact: true });
  const mobile = info.project.name === 'mobile';
  const folderChoice = mailbox.locator('.mail-folder-choice');
  if (mobile) {
    await expect(mailbox.getByRole('heading', { level: 1 })).toHaveText(accounts[0].email);
    await expect(trigger.locator('svg.lucide-chevron-down')).toHaveCount(0);
    await expect(mailbox.locator('.mail-folder-head')).toHaveCount(0);
    await expect(mailbox.locator('.mail-total + button')).toHaveAccessibleName('刷新');
    await expect(page.getByRole('tab', { name: '发现' })).toHaveAttribute('aria-selected', 'true');
    await folderChoice.getByText(accounts[0].email).click();
    await page.getByRole('radio', { name: '已发送邮件' }).click();
    await expect(folderChoice).toHaveAccessibleName(accounts[0].email + ', 文件夹, 已发送邮件');
  }
  const menu = mailbox.locator('.mail-account-menu');
  const open = async () => {
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(menu).toBeVisible();
  };
  await open();
  await expect(menu.getByRole('radio', { name: accounts[0].email })).toBeChecked();
  await expect.poll(async () => {
    const anchor = await trigger.boundingBox();
    const panel = await menu.boundingBox();
    return anchor && panel ? Math.abs(panel.y - anchor.y - anchor.height) : Infinity;
  }).toBeLessThan(16);
  const last = menu.getByRole('radio', { name: lastAccount.email });
  const add = menu.getByRole('button', { name: '添加邮箱' });
  await expect(add).toBeInViewport();
  await last.scrollIntoViewIfNeeded();
  await expect(add).toBeInViewport();
  await last.click();
  await expect(trigger).toHaveAttribute('title', lastAccount.email);
  if (mobile) {
    const address = folderChoice.getByText(lastAccount.email);
    await expect(address).toHaveCSS('text-overflow', 'ellipsis');
    expect(await address.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    const arrow = folderChoice.locator('svg.lucide-chevron-down');
    await expect(arrow).toBeInViewport({ ratio: 1 });
    await arrow.click();
    await expect(page.getByRole('radio', { name: '收件箱' })).toBeChecked();
    await page.getByRole('radio', { name: '收件箱' }).click();
  }
  await expect(menu).toBeHidden();
  await open();
  await add.click();
  await expect(mailbox.locator('.mail-connect')).toBeVisible();
});
