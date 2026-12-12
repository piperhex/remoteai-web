import { expect, test } from '@playwright/test';
import { visibility } from './chat-background';
import { connect, fixtureUrl, login, navigate, openChatList, operationCount, screenshot, state } from './chat-helpers';

for (const mode of ['light', 'dark']) for (const source of ['browser', 'background']) {
  test(`keeps chat messages and reading position when returning from the ${source} (${mode})`,
    async ({ page, request }, info) => {
      await page.addInitScript(mode => localStorage.setItem('codex-switch.web.theme.v1', mode), mode);
      await request.post(`${fixtureUrl}/test/reset`);
      await login(page);
      await connect(page);
      await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'history-pages' } });
      await openChatList(page);
      await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
      const items = page.locator('[data-message-id]');
      await expect(items).toHaveCount(10);
      const history = page.locator('.chat-messages');
      await page.getByRole('textbox', { name: '聊天消息' }).fill('回来继续编辑');
      await history.evaluate(node => { node.scrollTop = Math.max(1, (node.scrollHeight - node.clientHeight) / 2); });
      const scrollTop = await history.evaluate(node => node.scrollTop);
      const ids = await items.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-message-id')));
      const connections = (await state(request)).mobileConnections;
      const prefix = `web-${info.project.name}-${mode}`;
      await screenshot(page, info, `${prefix}-chat-before-${source}`);
      if (source === 'background') await visibility(page, false);
      else {
        await navigate(page, '浏览器');
        await expect(page.locator('.browser-main-page')).toBeVisible();
        await screenshot(page, info, `${prefix}-browser`);
      }
      // Offscreen rows may release their DOM contents, but the history and row identities must survive.
      await expect(items).toHaveCount(10);
      expect(await items.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-message-id')))).toEqual(ids);
      const reads = await operationCount(request, 'syncHistory');
      await request.post(`${fixtureUrl}/test/history-delay`, { data: { milliseconds: 5000 } });
      if (source === 'background') await visibility(page, true);
      else await navigate(page, '聊天');
      await expect.poll(() => operationCount(request, 'syncHistory')).toBeGreaterThan(reads);
      await expect(page.getByText('正在加载聊天记录…', { exact: true })).toHaveCount(0);
      await expect(items).toHaveCount(10);
      await expect(page.getByText('历史消息 28', { exact: true })).toBeVisible();
      expect(await history.evaluate(node => node.scrollTop)).toBeCloseTo(scrollTop, 0);
      await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('回来继续编辑');
      const resumed = await state(request);
      expect(resumed.mobileConnections).toBe(connections);
      expect(resumed.synchronization.at(-1)?.changedItems).toBe(0);
      await screenshot(page, info, `${prefix}-chat-returned-from-${source}`);
      await request.post(`${fixtureUrl}/test/history-delay`, { data: { milliseconds: 0 } });
    });
}
