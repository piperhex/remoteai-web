import { expect, test } from '@playwright/test';
import { connect, fixtureUrl, login, openChatList, screenshot, state } from './chat-helpers';

for (const theme of ['light', 'dark'] as const) {
  test(`mobile user messages support copying and editing in ${theme} mode`, async ({ page, request, context }, info) => {
    test.skip(info.project.name !== 'mobile');
    await page.emulateMedia({ colorScheme: theme });
    if (theme === 'light') await page.addInitScript(() => {
      RTCPeerConnection.prototype.setRemoteDescription = async () => { throw new Error('Fixture requires relay'); };
      RTCPeerConnection.prototype.createOffer = async () => { throw new Error('Fixture requires relay'); };
    });
    if (theme === 'dark') await page.addInitScript(() => localStorage.setItem('codex-switch:global-font-size', '18'));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await request.post(`${fixtureUrl}/test/reset`);
    await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'history-empty' } });
    const original = '这个改成点击触发展开和收起';
    const earlier = '请看一下这条消息的操作。';
    for (const [index, text] of [earlier, original].entries()) {
      const turn = { id: `turn-${index}`, status: index ? 'inProgress' : 'completed', items: [
        { id: `user-${index}`, type: 'userMessage', text },
        { id: `reply-${index}`, type: 'agentMessage', text: index ? '好的，点击即可切换。' : '你希望怎么调整？' },
      ] };
      await request.post(`${fixtureUrl}/test/chat-event`, { data: {
        method: index ? 'turn/started' : 'turn/completed', params: { threadId: 'demo-chat', turn },
      } });
    }
    await login(page);
    await connect(page);
    await openChatList(page);
    await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
    const rows = page.locator('.chat-user-message-wrap');
    const actions = rows.locator('.chat-message-actions');
    await expect(rows).toHaveCount(2);
    await expect(actions.first().getByRole('button')).toHaveCount(1);
    await expect(actions.last().getByRole('button')).toHaveCount(2);
    await expect(actions).toHaveText(['', '']);
    const edit = rows.last().getByRole('button', { name: '编辑消息', exact: true });
    await expect(edit).toBeEnabled();
    await screenshot(page, info, `web-${theme}-actions`);
    await actions.first().getByRole('button', { name: '复制消息' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(earlier);
    await edit.click();
    const input = page.getByRole('textbox', { name: '编辑消息内容' });
    await expect(input).toHaveValue(original);
    const send = rows.last().getByRole('button', { name: '发送', exact: true });
    await input.fill(' ');
    await expect(send).toBeDisabled();
    await rows.last().getByRole('button', { name: '取消编辑' }).click();
    expect((await state(request)).threads[0].turns?.at(-1)?.status).toBe('inProgress');
    await edit.click();
    await expect(input).toHaveValue(original);
    const replacement = '请改成点击展开，再点一次收起。';
    await input.fill(replacement);
    if (theme === 'light') await expect(page.getByText(/· Relay$/).first()).toBeVisible();
    await screenshot(page, info, `web-${theme}-editing`);
    await send.click();
    await expect(rows.last()).toContainText(replacement);
    await expect(rows.first()).toContainText(earlier);
    expect((await state(request)).operations.filter(op => op.operation === 'editMessage')).toMatchObject([
      { threadId: 'demo-chat', turnId: 'turn-1', itemId: 'user-1', interruptTurnId: 'turn-1', text: replacement },
    ]);
  });
}
