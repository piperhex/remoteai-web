import { expect, test, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';
import { closeChatSettings } from './chat-settings';
import { clickDownloadAction } from './download-test-actions';
import { openChatList, connect, fixtureUrl, login, navigate, operationCount, screenshot, send, settled, state }
  from './chat-helpers';

const closeSheet = (page: Page) => page.getByRole('button', { name: /^(关闭|关闭详情抽屉)$/ }).last().click();
async function selectChat(page: Page) {
  await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
}
test.beforeEach(async ({ page, request }) => {
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page);
  await connect(page);
  await expect(page.getByRole('status').filter({ hasText: 'P2P' })).toBeVisible({ timeout: 16_000 });
});

test('renders rich replies, folded work, nested output, file previews and reply quotes', async ({ page, request }, info) => {
  // Exercise the browser-download fallback; the native OS save picker is outside Playwright's page automation.
  await page.evaluate(() => Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true }));
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'web-parity' } });
  await selectChat(page);
  await expect(page.getByRole('heading', { name: '聊天界面测试', exact: true })).toBeVisible();
  await expect(page.locator('.chat-messages table')).toContainText('自动换行');
  await expect(page.locator('.chat-messages .chat-code-block pre')).toHaveText('const ready: boolean = true;');
  await expect(page.locator('.chat-messages .chat-code-block pre span[style]')).not.toHaveCount(0);
  await expect(page.locator('.chat-messages .chat-activity')).toHaveCount(0);
  await expect(page.locator('.chat-messages').getByRole('button', { name: '下载', exact: true })).toHaveCount(0);
  await screenshot(page, info, 'rich-chat');
  await page.getByRole('button', { name: /查看处理过程/ }).click();
  const desktop = info.project.name === 'desktop';
  if (desktop) await page.getByRole('button', { name: /查看连续操作/ }).click();
  const command = page.getByRole('button', { name: '已运行 · npm test', exact: true });
  await command.click();
  await expect(page.getByText('OUTPUT_START', { exact: false }).last()).toBeVisible();
  if (!desktop) {
    const output = page.locator('.chat-work-drawer .chat-virtual-command-viewport').last();
    await expect.poll(async () => {
      await output.evaluate(node => { node.scrollTop = node.scrollHeight; });
      return output.innerText();
    }).toContain('OUTPUT_END');
  }
  await expect(page.getByText('OUTPUT_END', { exact: false }).last()).toBeVisible();
  await command.click();
  await expect(command).toHaveAttribute('aria-expanded', 'false');
  const preview = page.getByRole('button', { name: /preview/ });
  await preview.click();
  if (!desktop) await expect(page.getByRole('heading', { name: '工具结果' })).toBeVisible();
  await expect(page.getByRole('img', { name: '工具返回的图片' })).toBeVisible();
  await preview.click();
  const edits = page.getByRole('button', { name: /^文件修改/ });
  await edits.click();
  await page.getByRole('button', { name: /^查看文件修改记录：/ }).click();
  if (desktop) {
    await expect(page.getByRole('dialog', { name: '文件更改详情', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '关闭详情抽屉' }).click();
  } else {
    const details = page.getByRole('dialog', { name: '文件修改记录', exact: true });
    await expect(details.locator('.chat-diff')).toBeVisible();
    await details.locator('.chat-diff-file summary').first().click();
    await expect(details.locator('.chat-diff-line.remove').first()).toBeVisible();
    await details.getByRole('button', { name: '关闭', exact: true }).click();
  }
  await edits.click();
  await expect(edits).toHaveAttribute('aria-expanded', 'false');
  if (desktop) await page.getByRole('button', { name: /查看处理过程/ }).click();
  else await closeSheet(page);
  await page.getByRole('button', { name: /查看本轮修改：3 个文件/ }).click();
  if (desktop) {
    const details = page.getByRole('dialog', { name: '文件更改详情', exact: true });
    await expect(details).toBeVisible();
    await expect(details).toContainText('3 个文件');
    await details.getByRole('button', { name: '并排', exact: true }).click();
    await expect(details.getByText('修改前', { exact: true })).toBeVisible();
  } else {
    const details = page.getByRole('dialog', { name: '本轮修改', exact: true });
    await expect(details.locator('.chat-diff')).toBeVisible();
    await expect(details.locator('.chat-diff > section')).toHaveCount(2);
    await details.locator('.chat-diff-file summary').first().click();
    await expect(details.locator('.chat-diff-line.add').first()).toBeVisible();
  }
  await screenshot(page, info, 'grouped-diff');
  if (desktop) await page.getByRole('button', { name: '关闭详情抽屉' }).click();
  else await closeSheet(page);
  await page.getByRole('button', { name: '查看文件', exact: true }).click();
  await expect(page.getByText(/第 2 行$/)).toBeVisible();
  await expect(page.getByRole('button', { name: '复制文件内容' })).toBeVisible();
  if (desktop) {
    await page.getByRole('button', { name: '文件操作：src/note.ts' }).click();
    await expect(page.getByRole('menuitem', { name: '下载到本机…' })).toBeEnabled();
    await page.keyboard.press('Escape');
  } else await expect(page.getByRole('button', { name: '下载', exact: true })).toBeVisible();
  await screenshot(page, info, 'file-preview-download');
  if (desktop) await page.getByRole('button', { name: '关闭详情抽屉' }).click();
  else await navigate(page, '聊天');
  await page.getByRole('button', { name: '播放视频', exact: true }).click();
  await expect(page.locator('video')).toBeVisible();
  await expect.poll(() => page.locator('video').evaluate(video => video.readyState)).toBeGreaterThan(0);
  const videoTask = page.getByRole('article', { name: 'test.mp4', exact: true });
  if (desktop) {
    await page.getByRole('button', { name: '文件操作：F:/projects/demo/test.mp4' }).click();
    await page.getByRole('menuitem', { name: '下载到本机…' }).click();
    await expect(page.getByText('已加入下载管理。', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '关闭详情抽屉' }).click();
    await navigate(page, '下载管理');
    await expect(videoTask).toContainText('文件已就绪');
  } else {
    await page.getByRole('button', { name: '下载', exact: true }).click();
    await expect(page.getByRole('button', { name: '保存到设备', exact: true })).toBeEnabled();
    await expect(page.getByText('下载会在后台继续，可在“下载管理”查看进度。')).toBeVisible();
  }
  const saving = page.waitForEvent('download');
  if (desktop) await clickDownloadAction(page, videoTask, '保存到设备');
  else await page.getByRole('button', { name: '保存到设备', exact: true }).click();
  const saved = await saving;
  expect(saved.suggestedFilename()).toBe('test.mp4');
  expect(await saved.failure()).toBeNull();
  await navigate(page, '聊天');
  await page.locator('.chat-assistant-message').last().getByRole('button', { name: '引用回复' }).click();
  await expect(page.getByRole('button', { name: '移除引用' })).toBeVisible();
  await send(page, '继续检查引用内容');
  await settled(page);
  const sent = (await state(request)).operations.findLast(entry => entry.operation === 'send');
  expect(sent?.text).toContain('聊天界面测试');
  expect(sent?.text).toContain('继续检查引用内容');
  await expect(page.getByRole('button', { name: '移除引用' })).toHaveCount(0);
  await expect(page.locator('.chat-message-quote')).toBeVisible();
  expect(errors).toEqual([]);
});

test('sends skills, plugin and file capsules and keeps goal controls removable', async ({ page, request }, info) => {
  const input = page.getByRole('textbox', { name: '聊天消息' });
  await input.fill('/');
  await expect(page.getByRole('menuitem', { name: '目标模式' })).toBeVisible();
  await page.getByRole('menuitem', { name: '使用技能 代码检查', exact: true }).click();
  await expect(input).toHaveValue('$review ');
  await page.getByRole('button', { name: '添加内容', exact: true }).click();
  await page.getByRole('menuitem', { name: '插件', exact: true }).click();
  await page.getByRole('menuitem', { name: '使用插件 GitHub' }).click();
  await expect(page.getByRole('button', { name: '移除GitHub', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '添加内容', exact: true }).click();
  await page.getByRole('menuitem', { name: '项目文件', exact: true }).click();
  await page.getByRole('button', { name: 'assets', exact: true }).click();
  await page.getByRole('button', { name: 'notes.txt', exact: true }).click();
  await page.getByRole('button', { name: '添加内容', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: '文件', exact: true }).click();
  await (await chooser).setFiles({ name: 'test.txt', mimeType: 'text/plain', buffer: Buffer.from('Web file test') });
  await expect(page.getByRole('button', { name: '移除附件：test.txt' })).toBeVisible();
  await screenshot(page, info, 'composer-capsules');
  await page.getByRole('button', { name: '发送消息' }).click();
  await settled(page);
  const sent = (await state(request)).operations.findLast(entry => entry.operation === 'send');
  expect(sent?.skills).toEqual([{ name: 'review', path: 'F:/skills/review/SKILL.md' }]);
  expect(sent?.attachments).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: 'plugin', path: 'plugin://github@fixture' }),
    expect.objectContaining({ kind: 'file', path: 'F:/projects/demo/assets/notes.txt' }),
    expect.objectContaining({ name: 'test.txt', data: Buffer.from('Web file test').toString('base64') }),
  ]));
  await verifyGoalControls(page, request, info);
});

async function verifyGoalControls(page: Page, request: APIRequestContext, info: TestInfo) {
  const input = page.getByRole('textbox', { name: '聊天消息' });
  await input.fill('/plan');
  await input.press('Enter');
  const toolbar = page.locator('.chat-composer-actions');
  const plan = toolbar.getByRole('button', { name: '退出计划模式', exact: true });
  await expect(plan).toHaveText('计划');
  await expect(input).toHaveValue('');
  await expect(input).toHaveAttribute('placeholder', '描述任务，先生成计划…');
  await expect(input).toBeFocused();
  await screenshot(page, info, 'plan-mode', 'initial');
  await input.fill('/goal');
  await input.press('Enter');
  await expect(plan).toHaveCount(0);
  const exit = toolbar.getByRole('button', { name: '退出目标模式', exact: true });
  await expect(exit).toHaveText('目标');
  await expect(input).toHaveValue('');
  await expect(input).toHaveAttribute('placeholder', '描述想完成的目标…');
  const objective = '完成聊天界面测试，确保手机窄屏上的目标文字完整换行，点击后可以查看全部内容。\n'
    + '同时验证桌面布局与移除目标按钮。';
  await input.fill(objective);
  await screenshot(page, info, 'goal-mode', 'initial');
  await exit.click();
  await expect(exit).toHaveCount(0);
  expect(await operationCount(request, 'goalSet')).toBe(0);
  await expect(input).toHaveValue(objective);
  await input.fill('/goal');
  await page.getByRole('menuitem', { name: '目标模式' }).click();
  await input.fill(objective);
  await expect(input).toHaveValue(objective);
  await send(page, objective);
  await expect.poll(() => operationCount(request, 'goalSet')).toBe(1);
  const saved = toolbar.locator('[data-composer-mode="goal"]');
  await expect(saved).toHaveText('目标');
  await expect(page.locator('.chat-composer-content [data-composer-mode]')).toHaveCount(0);
  expect(await saved.evaluate(element => element.clientWidth < element.parentElement!.clientWidth / 2)).toBe(true);
  await screenshot(page, info, 'goal-saved', 'initial');
  const viewGoal = page.getByRole('button', { name: '查看目标', exact: true });
  if (info.project.use.hasTouch) await viewGoal.tap(); else await viewGoal.click();
  await expect(page.locator('.chat-goal-details .chat-goal-objective')).toHaveText(objective);
  await expect(page.locator('.chat-goal-details .chat-goal-objective')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.chat-goal-details')).toContainText('进行中');
  expect((await page.locator('.chat-goal-details').boundingBox())!.width).toBeLessThanOrEqual(400);
  expect(await operationCount(request, 'goalClear')).toBe(0);
  await screenshot(page, info, 'goal-details');
  await closeSheet(page);
  await page.getByRole('button', { name: '移除目标', exact: true }).click();
  await expect.poll(() => operationCount(request, 'goalClear')).toBe(1);
  await expect(viewGoal).toHaveCount(0);
}

test('changes context capacity and opens profile, account picker and token summary', async ({ page, request }, info) => {
  await selectChat(page);
  const desktop = info.project.name === 'desktop';
  if (desktop) {
    await page.getByRole('button', { name: '查看上下文用量' }).click();
    const context = page.getByRole('dialog', { name: '背景信息窗口' });
    await expect(context).toContainText('暂无上下文用量');
    await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'context-usage' } });
    await expect(context).toContainText('6% 已用（剩余 94%）');
    await expect(context).toContainText('已用 14.6K Token，共 258.4K');
    await screenshot(page, info, 'context-window');
    await page.getByRole('button', { name: '设置当前对话的上下文容量' }).click();
    await page.getByRole('combobox', { name: '上下文容量（K Token）' }).click();
    await page.locator('.ant-select-item-option').getByText('400K', { exact: true }).click();
  } else {
    await page.getByRole('button', { name: /聊天设置/ }).click();
    await page.getByRole('button', { name: '对话上下文设置', exact: true }).click();
    await page.getByRole('button', { name: '400K', exact: true }).click();
  }
  await expect(page.getByRole(desktop ? 'combobox' : 'textbox', { name: '上下文容量（K Token）' })).toHaveValue('400');
  await expect(page.getByText('新容量从下一轮开始使用，不会打断当前回复。', { exact: false })).toBeVisible();
  await screenshot(page, info, 'context-capacity');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect.poll(async () => (await state(request)).operations.findLast(entry =>
    entry.operation === 'contextSettingsWrite')?.settings).toEqual({ capacity: 400000 });
  await expect(page.getByText('上下文容量已保存，下一轮生效。', { exact: true })).toBeVisible();
  await screenshot(page, info, 'context-capacity-saved');
  if (desktop) {
    await expect(page.getByRole('dialog', { name: '对话上下文设置' })).toHaveCount(0);
    await page.getByRole('button', { name: '查看上下文用量' }).click();
    await expect(page.getByRole('dialog', { name: '背景信息窗口' })).toContainText('对话设置：400K Token');
    await page.keyboard.press('Escape');
  } else await closeChatSettings(page);
  await openChatList(page);
  const accountMenu = page.getByRole('button', {
    name: desktop ? /^切换 GUI 账户：/ : '打开头像菜单', exact: !desktop,
  });
  if (desktop) {
    await expect(accountMenu).toContainText('演示账户一');
    await expect(accountMenu.getByRole('progressbar', { name: '主用量剩余' })).toHaveAttribute('aria-valuenow', '28');
  } else {
    await expect(accountMenu).toHaveText('演示');
    await expect(accountMenu.locator('svg')).toHaveCount(0);
    expect((await page.locator('.chat-drawer-footer:visible').boundingBox())!.height).toBeLessThanOrEqual(70);
  }
  await screenshot(page, info, 'compact-account-footer');
  await accountMenu.click();
  if (!desktop) await page.getByRole('button', { name: '切换账户', exact: true }).click();
  const accountChoices = desktop ? page.getByRole('region', { name: '账户列表' }) : page;
  await expect(accountChoices.getByRole('button', { name: desktop ? /演示账户一/ : '演示账户一', exact: !desktop }))
    .toHaveAttribute('aria-pressed', 'true');
  await accountChoices.getByRole('button', { name: desktop ? /演示账户二/ : '演示账户二', exact: !desktop }).click();
  await expect(desktop ? accountMenu : page.getByRole('button', { name: '切换账户', exact: true }))
    .toContainText('演示账户二');
  await expect(page.getByRole('button', { name: 'Token 汇总', exact: true })).toHaveCount(0);
  if (!desktop) await closeSheet(page);
  if (info.project.name === 'mobile') await page.locator('.chat-drawer .ant-drawer-close').click();
  await navigate(page, '发现');
  await page.locator('.discovery-list').getByRole('button', { name: 'Token 汇总', exact: true }).click();
  await expect(page.getByRole('heading', { name: '每日 Token 趋势' })).toBeVisible();
  await screenshot(page, info, 'token-summary');
  await page.getByRole('spinbutton', { name: '统计周数，1 至 52 周' }).fill('2');
  await page.getByRole('button', { name: '应用', exact: true }).click();
  await expect.poll(async () => (await state(request)).operations.findLast(entry =>
    entry.operation === 'tokenSummary')?.weeks).toBe(2);
  await closeSheet(page);
  await expect(page.getByRole('heading', { name: '发现', exact: true })).toBeVisible();
  const count = await operationCount(request, 'tokenSummary');
  await page.waitForTimeout(2300);
  expect(await operationCount(request, 'tokenSummary')).toBe(count);
});

test('answers asynchronous questions without blocking the draft and preserves independent search', async ({ page, request }, info) => {
  await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'async-parity' } });
  await selectChat(page);
  await page.getByRole('textbox', { name: '聊天消息' }).fill('草稿保持不变');
  const desktop = info.project.name === 'desktop';
  const question = desktop ? page.getByRole('region', { name: '问题', exact: true })
    : page.getByRole('button', { name: /回答补充问题/ });
  if (desktop) {
    await expect(question.getByRole('radio', { name: /输入框$/ })).toBeChecked();
    await question.getByRole('radio', { name: /聊天记录$/ }).click();
    await question.getByRole('navigation').getByRole('button', { name: '下一题' }).click();
    await expect(question.getByRole('button', { name: '发送', exact: true })).toBeDisabled();
  } else {
    await question.click();
    await expect(page.getByRole('radio', { name: '输入框', exact: true })).toBeChecked();
    await expect(page.getByRole('button', { name: '提交回答' })).toBeDisabled();
    await page.getByRole('radio', { name: '聊天记录', exact: true }).check();
  }
  await page.getByRole('textbox', { name: '还有哪些细节？' }).fill('表格和代码高亮');
  await page.getByRole('textbox', { name: '还有哪些细节？' }).press('Shift+Enter');
  await expect(page.getByRole('textbox', { name: '还有哪些细节？' })).toHaveValue('表格和代码高亮\n');
  await screenshot(page, info, 'follow-up-answer-dialog');
  await page.getByRole('textbox', { name: '还有哪些细节？' }).press('Enter');
  await expect(question).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('草稿保持不变');
  await openChatList(page);
  await page.getByRole('button', { name: '搜索聊天', exact: true }).click();
  await page.getByRole('textbox', { name: '搜索聊天' }).fill('不存在');
  await expect(page.getByText('没有找到相关聊天')).toBeVisible();
  if (desktop) await page.getByRole('button', { name: '清空搜索', exact: true }).click();
  else await closeSheet(page);
  const list = desktop ? page.getByRole('region', { name: '演示项目', exact: true }) : page;
  await expect(list.getByRole('button', { name: '移动端聊天体验', exact: true })).toBeVisible();
});

test('searches directly in the desktop sidebar and restores chats when cleared', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Inline search is for the desktop layout');
  const sidebar = page.locator('.chat-sidebar');
  const search = sidebar.getByRole('textbox', { name: '搜索聊天' });
  await sidebar.getByRole('button', { name: '搜索聊天' }).click();
  await expect(search).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await search.fill('移动端');
  await expect(sidebar.getByRole('button', { name: '移动端聊天体验', exact: true })).toBeVisible();
  await expect(sidebar.locator('.chat-project-group')).toHaveCount(0);
  await screenshot(page, info, 'inline-sidebar-search');
  await sidebar.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
  await search.fill('不存在');
  await expect(sidebar.getByText('没有找到相关聊天')).toBeVisible();
  await search.press('Escape');
  await expect(search).toBeEmpty();
  await expect(search).toBeFocused();
  await expect(sidebar.getByRole('region', { name: '演示项目', exact: true })).toBeVisible();
  await search.fill('移动端');
  await sidebar.locator('.ant-segmented-item').filter({ hasText: '已归档' }).click();
  await expect(sidebar.getByText('没有找到相关聊天')).toBeVisible();
  await expect(search).toHaveValue('移动端');
  await sidebar.locator('.ant-segmented-item').filter({ hasText: '最近' }).click();
  await expect(sidebar.getByRole('button', { name: '移动端聊天体验', exact: true })).toBeVisible();
  await sidebar.getByRole('button', { name: '清空搜索', exact: true }).click();
  await expect(search).toBeFocused();
  await expect(sidebar.getByRole('region', { name: '演示项目', exact: true })).toBeVisible();
});

test('cancels a question without sending an answer and keeps it dismissed after reload',
  async ({ page, request }, info) => {
  await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'async-parity' } });
  await selectChat(page);
  const input = page.getByRole('textbox', { name: '聊天消息' });
  await input.fill('保留这份草稿');
  await screenshot(page, info, 'question-delete');
  const before = await operationCount(request, 'queueEnqueue');
  const desktop = info.project.name === 'desktop';
  const question = desktop ? page.getByRole('region', { name: '问题', exact: true })
    : page.getByRole('button', { name: /回答补充问题/ });
  if (desktop) await question.getByRole('button', { name: '关闭补充信息' }).click();
  else {
    await question.click();
    await page.getByRole('button', { name: '取消回答', exact: true }).click();
  }
  await expect(question).toHaveCount(0);
  await expect(input).toHaveValue('保留这份草稿');
  expect(await operationCount(request, 'queueEnqueue')).toBe(before);
  expect(await operationCount(request, 'send')).toBe(0);
  await page.reload();
  await connect(page);
  await selectChat(page);
  await expect(question).toHaveCount(0);
  await expect(page.locator('.chat-message-content')).toContainText('下一步验证什么？');
});
