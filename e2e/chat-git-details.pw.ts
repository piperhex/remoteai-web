import { expect, test } from '@playwright/test';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { connect, fixtureUrl, login, openChatList, screenshot, state } from './chat-helpers';
import { openChatTool } from './chat-tool-actions';

// The first navigation includes Vite's cold transform of the desktop host fixture.
test.use({ navigationTimeout: 120_000, launchOptions: testBrowserLaunchOptions({
  args: ['--blink-settings=caretBrowsingEnabled=true'], ignoreDefaultArgs: ['--hide-scrollbars'],
}) });

test('remote Git loads commit details inline and keeps them when returning from a file', async ({
  page, request, isMobile,
}, info) => {
  await request.post(`${fixtureUrl}/test/reset`, { data: { gitHost: 'staging' } });
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const drawer = page.getByRole('dialog', { name: 'Git', exact: true });
  await drawer.getByRole('tab', { name: '日志', exact: true }).click();
  const row = drawer.locator('.git-history-row').first();
  await expect(row).toContainText('合并工具面板');
  if (isMobile) await row.tap();
  else await row.click();
  const details = drawer.getByRole('region', { name: '提交详情' });
  await expect(details).toContainText('更新搜索结果和历史记录。');
  await expect(details).toContainText('origin/main');
  await expect(details.locator('strong')).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await expect(page.getByRole('dialog', { name: '提交详情' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '提交详情' })).toHaveCount(0);
  const reads = async () => (await state(request)).operations
    .filter(op => op.tool === 'timeline').map(op => op.request);
  const expected = [{ action: 'details', commit: 'e950cd31'.padEnd(40, '5') }];
  expect(await reads()).toEqual(expected);
  const file = drawer.getByRole('button', { name: '查看 docs/工具说明.md', exact: true });
  await expect(file).toBeInViewport();
  await screenshot(page, info, 'inline-commit-details', 'initial');
  await file.click();
  const diff = page.locator('.git-diff-modal');
  await expect(diff).toContainText('committed change');
  await diff.locator('.ant-modal-close').click();
  await expect(diff).toBeHidden();
  await expect(details).toContainText('origin/main');
  expect(await reads()).toEqual(expected);
  await drawer.getByRole('button', { name: '返回提交记录', exact: true }).click();
  await expect(details).toHaveCount(0);
  await expect(row).toBeVisible();
});
