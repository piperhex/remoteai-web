import { expect, test } from '@playwright/test';
import { login, navigate, screenshot } from './chat-helpers';
import { clientUpdatesFixture } from './client-updates-fixture';

test('saves the server interval and reloads mail only on a pushed change', async ({ page }, info) => {
  let seconds = 10;
  let uid = 1;
  const reads: string[] = [];
  await page.clock.install();
  const publish = await clientUpdatesFixture(page, { mailbox: () => ({
    counts: { team: 1 }, versions: { team: String(uid) }, refreshSeconds: seconds,
  }) });
  await page.route('**/api/mailbox/**', route => {
    const endpoint = new URL(route.request().url()).pathname.split('/').pop();
    if (endpoint === 'messages' || endpoint === 'unread') reads.push(endpoint);
    if (endpoint === 'settings') {
      expect(route.request().method()).toBe('POST');
      seconds = route.request().postDataJSON().refreshSeconds;
      return route.fulfill({ json: { refreshSeconds: seconds } });
    }
    const responses: Record<string, unknown> = {
      providers: { providers: ['gmail'] }, accounts: { accounts: [{ id: 'team', email: 'team@example.test', provider: 'gmail' }] },
      folders: { folders: [{ id: 'INBOX', name: 'INBOX' }] },
      messages: { next: '', messages: [{ id: '1.' + uid, subject: 'Review ' + uid, from: 'Team', date: '', unread: true }] },
    };
    return endpoint && responses[endpoint] ? route.fulfill({ json: responses[endpoint] }) : route.abort();
  });
  await login(page);
  await navigate(page, '发现');
  await page.getByRole('button', { name: '邮箱', exact: true }).click();
  const mailbox = page.locator('.mailbox-page:visible');
  await expect(mailbox.getByText('Review 1')).toBeVisible();
  async function settings() {
    await mailbox.getByRole('button', { name: '我的邮箱' }).click();
    await mailbox.locator('.mail-account-menu').getByRole('button', { name: '设置' }).click();
  }
  await settings();
  const field = page.getByLabel('刷新周期（秒）', { exact: true });
  await expect(field).toHaveValue('10');
  await field.fill('4');
  const save = page.getByRole('button', { name: '保存', exact: true });
  await expect(save).toBeDisabled();
  await field.fill('7');
  await save.click();
  await expect(field).toBeHidden();
  expect(seconds).toBe(7);
  const initial = reads.slice();
  expect(initial).toContain('messages');
  expect(initial).not.toContain('unread');
  await page.clock.fastForward(22_000);
  expect(reads).toEqual(initial);
  uid++;
  publish('mailbox');
  await expect(mailbox.getByText('Review 2')).toBeVisible({ timeout: 15_000 });
  publish('mailbox');
  await page.clock.runFor(500);
  expect(reads).toEqual([...initial, 'messages']);
  await screenshot(page, info, 'mailbox-pushed');
  await settings();
  await expect(field).toHaveValue('7');
});

test('preloads mail, discovers a linked account on refresh and restores it offline', async ({ page }, info) => {
  const accounts = [{ id: 'qq', provider: 'qq', email: 'team@example.test' },
    { id: 'gmail', provider: 'gmail', email: 'design@example.test' }];
  const loaded: string[] = [];
  let offline = false;
  let linked = accounts.slice(0, 1);
  await page.route('**/api/mailbox/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (offline) return route.fulfill({ status: 503, json: { code: 'client.mail.unavailable' } });
    if (path.endsWith('/unread')) return route.fulfill({ json: { counts: {} } });
    if (path.endsWith('/providers')) return route.fulfill({ json: { providers: ['qq', 'gmail'] } });
    if (path.endsWith('/accounts')) return route.fulfill({ json: { accounts: linked } });
    if (path.endsWith('/folders')) return route.fulfill({ json: { folders: [{ id: 'INBOX', name: 'INBOX' }] } });
    const account = accounts.find(item => path.endsWith('/' + item.id + '/messages'));
    if (!account) return route.abort();
    loaded.push(account.id);
    return route.fulfill({ json: { next: '', total: 1, messages: [{ id: '1.1', unread: true,
      from: 'editor@example.test', subject: account.id === 'gmail' ? '周五设计评审' : '本周会议安排', date: '' }] } });
  });
  const open = async () => {
    await navigate(page, '发现');
    await page.getByRole('button', { name: '邮箱', exact: true }).click();
  };
  await login(page);
  await expect.poll(() => loaded).toEqual(['qq']);
  await open();
  const box = page.locator('.mailbox-page:visible');
  const switcher = box.getByRole('button', { name: '我的邮箱' });
  linked = accounts;
  await box.getByRole('button', { name: '刷新', exact: true }).click();
  await switcher.click();
  await box.getByRole('radio', { name: accounts[1].email }).click();
  await expect(box.locator('.mail-row')).toContainText('周五设计评审');
  await navigate(page, '设置');
  if (info.project.name === 'mobile') await navigate(page, '发现');
  else await open();
  await expect(switcher).toHaveAttribute('title', accounts[1].email);
  expect(loaded).toEqual(['qq', 'qq', 'gmail']);
  await screenshot(page, info, 'reopened-inbox');
  offline = true;
  await page.reload();
  await open();
  await expect(switcher).toHaveAttribute('title', accounts[1].email);
  await expect(box.locator('.mail-row')).toContainText('周五设计评审');
  await screenshot(page, info, 'restored-offline');
});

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
  const trigger = mailbox.getByRole('button', { name: '我的邮箱' });
  const mobile = info.project.name === 'mobile';
  const folderChoice = mailbox.locator('.mail-folder-choice');
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 740 });
    await expect(mailbox.getByRole('heading', { level: 1 })).toHaveText(accounts[0].email);
    await expect(trigger).toHaveText(accounts[0].email);
    await expect(trigger.locator('svg.lucide-chevron-down')).toBeVisible();
    await expect(folderChoice.locator('.mail-avatar')).toBeVisible();
    const accountBox = await trigger.boundingBox();
    const folderBox = await folderChoice.boundingBox();
    expect(accountBox && folderBox && accountBox.x + accountBox.width <= folderBox.x).toBe(true);
    await expect(mailbox.locator('.mail-folder-head')).toHaveCount(0);
    await expect(mailbox.locator('.mail-total + button')).toHaveAccessibleName('刷新');
    await expect(page.getByRole('tab', { name: '发现' })).toHaveAttribute('aria-selected', 'true');
    await folderChoice.tap();
    await page.getByRole('radio', { name: '已发送邮件' }).tap();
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
  if (mobile) await expect(menu).toBeInViewport({ ratio: 1 });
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
    const address = trigger.getByText(lastAccount.email);
    await expect(address).toHaveCSS('text-overflow', 'ellipsis');
    expect(await address.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
    const arrow = trigger.locator('svg.lucide-chevron-down');
    await expect(arrow).toBeInViewport({ ratio: 1 });
    await arrow.tap();
    await expect(last).toBeChecked();
    await menu.getByRole('radio', { name: '全部邮箱' }).tap();
    await expect(trigger).toHaveText('全部邮箱');
    await expect(folderChoice).toHaveCount(0);
    await trigger.tap();
    await menu.getByRole('radio', { name: accounts[0].email }).tap();
    await expect(trigger).toHaveText(accounts[0].email);
    await folderChoice.tap();
    await expect(page.getByRole('radio', { name: '收件箱' })).toBeChecked();
    await page.getByRole('radio', { name: '收件箱' }).click();
  }
  await expect(menu).toBeHidden();
  await open();
  await add.click();
  await expect(mailbox.locator('.mail-connect')).toBeVisible();
});
