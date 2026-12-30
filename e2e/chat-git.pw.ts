import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from '@playwright/test';
import { connect, fixtureUrl, login, navigate, openChatList, screenshot, state } from './chat-helpers';
import { openChatTool } from './chat-tool-actions';
import { checkInternalGitDrawer } from '../../desktop/e2e/git-drawer-checks';
import { testText } from '../../../scripts/i18n-fixture.mjs';
import { readFile } from 'node:fs/promises';

async function holdRow(page: Page, row: Locator) {
  await row.scrollIntoViewIfNeeded();
  const box = (await row.boundingBox())!;
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart',
      touchPoints: [{ x: box.x + Math.min(box.width / 2, 120), y: box.y + box.height / 2 }] });
    await expect(page.getByRole('menu')).toBeVisible();
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await session.detach(); }
  await expect(page.getByRole('menu')).toBeVisible();
}

test('mobile long presses open file, folder and commit actions without opening details', async ({
  page, request, isMobile,
}, info) => {
  test.skip(!isMobile, 'Touch interaction');
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const drawer = page.getByRole('dialog', { name: 'Git', exact: true });
  const file = drawer.getByRole('button', { name: '查看 src/app.ts', exact: true });
  await holdRow(page, file);
  await expect(page.locator('.git-diff-modal')).toHaveCount(0);
  await expect(drawer.getByRole('checkbox', { name: '选择 src/app.ts', exact: true })).not.toBeChecked();
  const menuBox = (await page.getByRole('menu').boundingBox())!;
  expect(menuBox.width).toBeLessThanOrEqual(400);
  expect(menuBox.x).toBeGreaterThanOrEqual(0);
  expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await screenshot(page, info, 'git-file-long-press');
  await page.getByRole('menuitem', { name: '回退单个文件', exact: true }).click();
  const rollback = page.getByRole('dialog', { name: '回退文件', exact: true });
  await expect(rollback).toContainText('src/app.ts');
  await rollback.getByRole('button', { name: '取消', exact: true }).click();
  expect((await state(request)).operations.filter(op => op.operation === 'guiGitFileAction')).toHaveLength(0);
  await file.tap();
  const diff = page.getByRole('dialog', { name: '文件更改详情', exact: true });
  await expect(diff.locator('[data-side="unified"]')).toContainText('new code');
  await diff.locator('.ant-modal-close').tap();
  await expect(diff).toBeHidden();
  await holdRow(page, drawer.getByRole('button', { name: '展开或收起 src/chat', exact: true }));
  await page.getByRole('menuitem', { name: '提交文件夹内改动', exact: true }).click();
  const commitDialog = page.getByRole('dialog', { name: '提交 2 个文件', exact: true });
  await expect(commitDialog.locator('li')).toHaveText(['src/chat/tools.ts', 'src/chat/menu.ts']);
  await commitDialog.getByRole('button', { name: '取消', exact: true }).click();
  await drawer.getByRole('tab', { name: '日志', exact: true }).click();
  const commitRow = drawer.locator('.git-history-row').nth(1);
  await holdRow(page, commitRow);
  await expect(page.getByRole('menuitem')).toHaveCount(4);
  await expect(drawer.locator('.git-commit-file')).toHaveCount(0);
  await screenshot(page, info, 'git-history-long-press');
  await page.getByRole('menuitem', { name: '重置当前分支到此提交…', exact: true }).click();
  const reset = page.getByRole('dialog', { name: '重置当前分支到此提交', exact: true });
  await expect(reset.getByRole('radio', { name: /Mixed/ })).toBeChecked();
  await reset.getByRole('button', { name: '取消', exact: true }).click();
  expect((await state(request)).operations.filter(op => op.operation === 'guiGitRevision')).toHaveLength(0);

  const box = (await commitRow.boundingBox())!;
  const session = await page.context().newCDPSession(page);
  try {
    const point = { x: box.x + 120, y: box.y + box.height / 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchMove',
      touchPoints: [{ x: point.x - 60, y: point.y }] });
    await page.waitForTimeout(650);
    await expect(page.getByRole('menu')).toBeHidden();
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await session.detach(); }
  await expect(drawer.locator('.git-commit-file')).toHaveCount(0);
});

test('Current Version autosaves through the project computer and reopens with the new text', async ({
  page, request, isMobile,
}, info) => {
  await request.post(`${fixtureUrl}/test/reset`, { data: { gitHost: 'staging' } });
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const open = page.getByRole('button', { name: '查看 config/devServer.js', exact: true });
  await open.click();
  const diff = page.locator('.git-diff-modal');
  const side = diff.locator('[data-editable=true]');
  await expect(side).toHaveAttribute('data-side', isMobile ? 'unified' : 'right');
  await expect(diff.getByRole('button', { name: '当前版本', exact: true })).toBeVisible();
  const value = side.locator('[data-line="6"] code mark');
  if (isMobile) await value.tap();
  else await value.click();
  const editor = diff.locator('.cm-content[contenteditable=true]');
  await expect(editor).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('Shift+End');
  await page.keyboard.insertText('port: 8181,');
  await expect(diff.locator('.git-diff-edit-status[data-state=saved]')).toBeVisible();
  await expect(editor).toBeFocused();
  await expect(editor).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await page.keyboard.press('ArrowLeft');
  await screenshot(page, info, 'current-version-saved', 'initial');
  // The host sends a fresh Git snapshot every five seconds. It must not remount the editor.
  const isSave = (op: Record<string, unknown>) => op.tool === 'staging'
    && (op.request as { action: string }).action === 'save';
  await expect.poll(async () => {
    const operations = (await state(request)).operations;
    const write = operations.findIndex(isSave);
    return write >= 0 && operations.slice(write + 1).some(op => op.operation === 'guiGitChanges');
  }, { timeout: 12_000 }).toBe(true);
  await expect(editor).toBeFocused();
  await expect(editor).toContainText('8181');
  const writes = (await state(request)).operations.filter(isSave);
  expect(writes).toHaveLength(1);
  expect(writes[0].request).toMatchObject({
    file: { path: 'config/devServer.js' }, text: expect.stringContaining('\n  port: 8181,\n'),
  });
  await diff.locator('.ant-modal-close').click();
  await expect(diff).toBeHidden();
  await open.click();
  await expect(side).toContainText('8181');
});

test('AI drafts all changes without checking or submitting files', async ({ page, request, isMobile }, info) => {
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const generate = page.getByRole('button', { name: 'AI 生成', exact: true });
  const message = page.getByRole('textbox', { name: '提交说明', exact: true });
  await expect(generate).toBeEnabled();
  await screenshot(page, info, 'git-ai-ready', 'initial');
  if (isMobile) await generate.tap();
  else await generate.click();
  await expect(message).toHaveValue(/src\/app\.ts.*README\.md/);
  await expect(message).toBeEditable();
  await expect(page.locator('.git-change-tree input:checked')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '提交 0 个文件', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '提交并推送', exact: true })).toBeDisabled();
  await screenshot(page, info, 'git-ai-filled', 'initial');
  const operations = (await state(request)).operations;
  const drafts = operations.filter(op => op.operation === 'guiGitGenerateMessage');
  expect(drafts).toHaveLength(1);
  expect(drafts[0].files).toHaveLength(6);
  expect(operations.some(op => op.operation === 'guiGitCommit' || op.operation === 'guiGitAction')).toBe(false);
  await message.fill('edited');
  await expect(generate).toBeDisabled();
});

test('AI commit settings sync across remote viewers and generate only selected files', async ({ page, browser, request }) => {
  await request.post(`${fixtureUrl}/test/reset`, { data: { gitHost: 'watch' } });
  const otherContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN' });
  const other = await otherContext.newPage();
  try {
    for (const viewer of [page, other]) {
      await login(viewer); await connect(viewer); await openChatList(viewer);
      await viewer.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
      await openChatTool(viewer, 'Git');
    }
    const auto = page.getByRole('checkbox', { name: '自动生成提交说明', exact: true });
    const remoteAuto = other.getByRole('checkbox', { name: '自动生成提交说明', exact: true });
    await auto.click();
    await expect(auto).toBeChecked();
    await expect(remoteAuto).toBeChecked();
    await expect(other.getByRole('textbox', { name: '提交说明', exact: true })).toBeDisabled();
    await remoteAuto.click();
    await expect(remoteAuto).not.toBeChecked();
    await expect(auto).not.toBeChecked();
    await page.getByRole('checkbox', { name: '选择 src/app.ts', exact: true }).check();
    await page.getByRole('button', { name: 'AI 生成', exact: true }).click();
    await expect(page.getByRole('textbox', { name: '提交说明', exact: true })).toHaveValue('feat: 更新 src/app.ts');
    await auto.click();
    await expect(auto).toBeChecked();
    await page.getByRole('button', { name: '提交并推送', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Git', exact: true }).getByRole('status'))
      .toHaveText('提交并推送完成');
    const operations = (await state(request)).operations;
    const generations = operations.filter(operation => operation.operation === 'guiGitGenerateMessage');
    expect(generations).toHaveLength(2);
    for (const generation of generations) expect(generation.files).toEqual([{ path: 'src/app.ts', version: 'app-v1' }]);
    expect(operations.find(operation => operation.operation === 'guiGitCommit')?.message).toBe('feat: 更新 src/app.ts');
    await expect(other.getByRole('button', { name: '查看 README.md', exact: true })).toBeVisible();
  } finally { await otherContext.close(); }
});

test('remote Git log pairs branches and keeps the full tag list accessible', async ({ page, request, isMobile }, info) => {
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const drawer = page.getByRole('dialog', { name: 'Git', exact: true });
  await drawer.getByRole('tab', { name: '日志', exact: true }).click();
  const head = drawer.locator('.git-history-row[data-head=true]');
  await expect(head.locator('.git-history-graph circle')).toHaveCount(2);
  const labels = head.locator('.gt-ref-labels');
  await expect(labels).toHaveText('origin & main');
  await expect(labels.locator('svg').last()).toHaveClass(/gt-ref-head/);
  if (isMobile) await labels.tap();
  else await labels.hover();
  const all = page.locator('.gt-ref-list:visible');
  await expect(all).toContainText('origin/main');
  await expect(all).toContainText('v1.1');
  await expect(all).toContainText('v1.2');
  await screenshot(page, info, 'git-log-tags', 'initial');
  await drawer.getByRole('button', { name: '日志显示选项', exact: true }).click();
  const names = page.getByRole('menuitemcheckbox', { name: '标签名称', exact: true });
  await expect(names).not.toBeChecked();
  await names.click();
  await expect(names).toBeChecked();
  await expect(labels).toContainText('v1.2');
  await screenshot(page, info, 'git-log-options', 'initial');
});

test('remote commit context actions and patches reach this browser download manager', async ({ page, request }, info) => {
  await page.addInitScript(() => { Object.defineProperty(window, 'showSaveFilePicker', { value: undefined }); });
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const drawer = page.getByRole('dialog', { name: 'Git', exact: true });
  await drawer.getByRole('tab', { name: '日志', exact: true }).click();
  const row = drawer.locator('.git-history-row').nth(1);
  await row.click({ button: 'right' });
  await expect(page.getByRole('menuitem')).toHaveCount(4);
  await screenshot(page, info, 'git-commit-context');
  await page.getByRole('menuitem', { name: '重置当前分支到此提交…', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '重置当前分支到此提交', exact: true });
  await expect(dialog.getByRole('radio', { name: /Mixed/ })).toBeChecked();
  await dialog.getByRole('radio', { name: /Soft/ }).check();
  await screenshot(page, info, 'git-reset-confirmation');
  await dialog.getByRole('button', { name: '确认重置', exact: true }).click();
  await expect(dialog).toBeHidden();
  const actions = (await state(request)).operations.filter(op => op.operation === 'guiGitRevision');
  expect(actions).toHaveLength(1);
  expect(actions[0]).toMatchObject({ action: 'reset', mode: 'soft', commit: '72c48df0'.padEnd(40, '4'),
    branch: 'main' });
  expect(actions[0].files).toHaveLength(6);
  await row.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '创建补丁…', exact: true }).click();
  await expect(drawer).toContainText('已加入下载管理。');
  await drawer.getByRole('button', {
    name: info.project.name === 'desktop' ? '关闭详情抽屉' : '关闭 Git', exact: true,
  }).click();
  await navigate(page, '发现');
  await page.locator('.discovery-list').getByRole('button', { name: '下载管理', exact: true }).click();
  const card = page.getByRole('article', { name: '72c48df04444.patch', exact: true });
  await expect(card).toContainText('文件已就绪');
  await expect(card).toContainText('我的工作电脑');
  await screenshot(page, info, 'git-patch-download');
  const downloading = page.waitForEvent('download');
  await card.getByRole('button', { name: '保存到设备', exact: true }).click();
  const downloaded = await downloading;
  expect(downloaded.suggestedFilename()).toBe('72c48df04444.patch');
  expect(await readFile((await downloaded.path())!, 'utf8')).toContain('+new\n');
  expect((await state(request)).operations.find(op => op.operation === 'downloadOpen'))
    .toMatchObject({ gitCommit: '72c48df0'.padEnd(40, '4'), cwd: expect.any(String) });
});

async function commitOnLegacyHost(drawer: Locator, request: APIRequestContext, info: TestInfo) {
  const message = drawer.getByRole('textbox', { name: '提交说明' });
  const mixed = drawer.getByRole('checkbox', { name: '选择 src/theme.css', exact: true });
  await drawer.getByRole('checkbox', { name: '全选', exact: true }).check();
  await expect(mixed).toBeChecked();
  await expect(drawer.getByRole('note')).toHaveText(testText('client.gitStaging.upgradeMixed'));
  await expect(drawer.getByRole('button', { name: 'AI 生成', exact: true })).toBeDisabled();
  await message.fill('完成剩余改动');
  await expect(drawer.getByRole('button', { name: '提交 5 个文件', exact: true })).toBeDisabled();
  await expect(drawer.getByRole('button', { name: '提交并推送', exact: true })).toBeDisabled();
  await screenshot(drawer.page(), info, 'git-legacy-mixed', 'initial');
  const commits = async () => (await state(request)).operations.filter(op => op.operation === 'guiGitCommit');
  const previous = await commits();
  await message.press('Control+Enter');
  await mixed.uncheck();
  await expect(message).toHaveValue('完成剩余改动');
  await expect(drawer.getByRole('note')).toBeHidden();
  await drawer.getByRole('button', { name: '提交 4 个文件', exact: true }).click();
  await expect(drawer.getByRole('button', { name: '查看 README.md', exact: true })).toHaveCount(0);
  await expect(mixed).not.toBeChecked();
  await screenshot(drawer.page(), info, 'git-legacy-preserved', 'initial');
  const submitted = await commits();
  expect(submitted).toHaveLength(previous.length + 1);
  const committed = submitted.at(-1);
  expect(committed?.files).toHaveLength(4);
  expect(committed?.files).not.toContainEqual(expect.objectContaining({ path: 'src/theme.css' }));

  // Leave a clean fixture for the existing sync checks by explicitly discarding only the remaining file.
  await mixed.check();
  await drawer.getByRole('button', { name: '回退所选文件', exact: true }).click();
  await drawer.page().getByRole('dialog', { name: '回退文件', exact: true })
    .getByRole('button', { name: '确认回退', exact: true }).click();
  await expect(drawer).toContainText('工作区没有未提交的改动。');
  const action = (await state(request)).operations.filter(op => op.operation === 'guiGitFileAction').at(-1);
  expect(action).toMatchObject({ action: 'rollback', files: [{ path: 'src/theme.css', version: 'theme-v1' }] });
}

async function checkDiffSize(diff: Locator, full: boolean) {
  await expect(diff).toHaveCSS('opacity', '1');
  await expect(diff).toHaveCSS('transform', 'none');
  const body = diff.locator('.ant-modal-body');
  await expect.poll(() => body.evaluate((el, maximized) => {
    const box = el.getBoundingClientRect();
    const target = maximized ? innerHeight : Math.min(innerHeight * .9, 1200);
    return Math.abs(box.height - target);
  }, full)).toBeLessThanOrEqual(1);
}

test('tools open Git changes, commit only checked files and draw merge history', async ({ page, request }, info) => {
  await request.post(`${fixtureUrl}/test/reset`, { data: { gitHost: 'watch' } });
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await screenshot(page, info, 'tools-layout');
  await openChatTool(page, 'Git');
  const drawer = page.getByRole('dialog', { name: 'Git', exact: true });
  await expect(drawer).toBeVisible();
  const app = drawer.getByRole('checkbox', { name: '选择 src/app.ts', exact: true });
  await expect(app).toBeVisible();
  if (info.project.name === 'desktop') await checkInternalGitDrawer(page);
  const reads = () => state(request).then(value =>
    value.operations.filter(op => op.operation === 'guiGitChanges').length);
  const initialReads = await reads();
  await expect.poll(reads, { timeout: 12_000 }).toBeGreaterThan(initialReads);
  const folder = drawer.getByRole('checkbox', { name: '选择 src/chat', exact: true });
  await folder.check();
  await expect(drawer.getByRole('checkbox', { name: '选择 src/chat/tools.ts', exact: true })).toBeChecked();
  await expect(drawer.getByRole('checkbox', { name: '选择 src/chat/menu.ts', exact: true })).toBeChecked();
  await drawer.getByRole('button', { name: '平铺', exact: true }).click();
  await expect(folder).toHaveCount(0);
  await expect(drawer.getByRole('checkbox', { name: '选择 src/chat/tools.ts', exact: true })).toBeChecked();
  await screenshot(page, info, 'git-flat');
  await drawer.getByRole('button', { name: '文件夹', exact: true }).click();
  await folder.uncheck();
  await expect(drawer.locator('[data-area="unstaged"]')).not.toHaveCount(0);
  await expect(drawer.locator('[data-area="staged"]')).not.toHaveCount(0);
  await expect(drawer.locator('[data-area="mixed"]')).not.toHaveCount(0);
  await drawer.getByRole('button', { name: '展开或收起 src/chat', exact: true }).click();
  await expect(drawer.getByRole('checkbox', { name: '选择 src/chat/tools.ts', exact: true })).toHaveCount(0);
  await app.check();
  const desktop = info.project.name === 'desktop';
  const view = drawer.getByRole('button', { name: '查看 src/app.ts', exact: true });
  await view.click();
  const diff = page.getByRole('dialog', { name: '文件更改详情', exact: true });
  await expect(diff.locator('.git-diff-pane')).toHaveCount(desktop ? 2 : 1);
  await expect(diff).toContainText('new code');
  await checkDiffSize(diff, !desktop);
  await screenshot(page, info, 'git-diff', 'initial');
  if (desktop) {
    await diff.getByRole('button', { name: '全屏浏览', exact: true }).click();
    await checkDiffSize(diff, true);
    await screenshot(page, info, 'git-full-diff', 'initial');
    await diff.getByRole('button', { name: '退出全屏', exact: true }).click();
    await checkDiffSize(diff, false);
  }
  await diff.locator('.ant-modal-close').click();
  await expect(diff).toBeHidden();
  await expect(app).toBeChecked();
  const message = drawer.getByRole('textbox', { name: '提交说明' });
  await message.fill('更新应用');
  await screenshot(page, info, 'git-changes');
  await message.fill('fail');
  await drawer.getByRole('button', { name: '提交 1 个文件', exact: true }).click();
  await expect(drawer.getByRole('alert')).toContainText('暂时无法完成此操作');
  await expect(app).toBeChecked();
  await expect(message).toHaveValue('fail');
  await message.fill('更新应用');
  await drawer.getByRole('button', { name: '提交 1 个文件', exact: true }).click();
  await expect(drawer.getByRole('status')).toHaveText('已提交 8f17d63a');
  await expect(app).toHaveCount(0);
  await expect(drawer.getByRole('checkbox', { name: '选择 README.md', exact: true })).not.toBeChecked();
  const submitted = (await state(request)).operations.filter(op => op.operation === 'guiGitCommit').at(-1);
  expect(submitted?.files).toEqual([{ path: 'src/app.ts', version: 'app-v1' }]);
  await drawer.getByRole('tab', { name: '日志', exact: true }).click();
  await expect(drawer.locator('.git-history-row')).toHaveCount(6);
  await expect(drawer.getByRole('button', { name: '加载更多提交' })).toHaveCount(0);
  // Count commits, including the current commit whose marker also has an outer ring.
  await expect(drawer.locator('.git-history-row .git-history-graph:has(circle)')).toHaveCount(6);
  await expect(drawer.locator('.git-history-graph line')).not.toHaveCount(0);
  await expect(drawer.locator('[data-head=true] .git-history-graph circle')).toHaveCount(2);
  await expect(drawer.locator('.git-history-row').first().locator('.gt-ref-head')).toBeVisible();
  await expect(drawer.getByRole('button', { name: '日志显示选项', exact: true })).toBeVisible();
  await expect(drawer).toContainText('feature/git');
  await screenshot(page, info, 'git-history');
  const bounds = (await drawer.boundingBox())!;
  expect(bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const diffCount = (await state(request)).operations.filter(op => op.operation === 'guiGitDiff').length;
  await drawer.locator('.git-history-row').nth(1).click();
  await expect(drawer.locator('.git-commit-file')).toHaveCount(4);
  await expect(drawer).toContainText('重命名');
  await expect(drawer).toContainText('docs/旧说明.md');
  await expect(diff).toHaveCount(0);
  expect((await state(request)).operations.filter(op => op.operation === 'guiGitDiff')).toHaveLength(diffCount);
  await screenshot(page, info, 'git-commit-files');
  await drawer.getByRole('button', { name: '查看 src/chat/tools.ts', exact: true }).click();
  await expect(diff).toContainText('committed change');
  await expect(diff.getByLabel('src/chat/tools.ts 的代码差异', { exact: true })).toBeVisible();
  const commitDiff = (await state(request)).operations.filter(op => op.operation === 'guiGitDiff').at(-1);
  expect(commitDiff).toMatchObject({ path: 'src/chat/tools.ts', commit: 'e950cd31'.padEnd(40, '5') });
  await checkDiffSize(diff, !desktop);
  await screenshot(page, info, 'git-commit-file-diff', 'initial');
  await diff.locator('.ant-modal-close').click();
  await expect(diff).toBeHidden();
  await expect(drawer.locator('.git-commit-file')).toHaveCount(4);
  await drawer.getByRole('button', { name: '返回提交记录', exact: true }).click();
  await expect(drawer.locator('.git-history-row')).toHaveCount(6);
  await drawer.getByRole('button', { name: '切换分支', exact: true }).click();
  const branches = drawer.getByRole('region', { name: '切换分支', exact: true });
  await expect(branches.getByRole('button', { name: /release/ })).toBeDisabled();
  await screenshot(page, info, 'git-branches');
  await branches.getByRole('button', { name: 'feature/git 本地', exact: true }).click();
  await expect(drawer.getByRole('button', { name: '切换分支', exact: true })).toContainText('feature/git');
  await drawer.getByRole('button', { name: '更新项目', exact: true }).click();
  await expect(drawer.getByLabel('整合方式', { exact: true })).toHaveValue('merge');
  await expect(drawer).toContainText('获取远程更新，并按所选方式整合到当前分支。');
  await expect(drawer).toContainText('本地修改（包括未跟踪文件）会自动保存，并在更新后恢复。');
  await expect(drawer.getByRole('button', { name: '执行 更新项目', exact: true })).toBeEnabled();
  await drawer.getByRole('button', { name: '获取 Fetch', exact: true }).click();
  await drawer.getByRole('button', { name: '执行 获取 Fetch', exact: true }).click();
  await expect(drawer.getByRole('status')).toHaveText('已获取远程记录');
  await drawer.getByRole('tab', { name: '提交', exact: true }).click();
  await commitOnLegacyHost(drawer, request, info);
  await drawer.getByRole('button', { name: '拉取 Pull', exact: true }).click();
  await drawer.getByLabel('整合方式', { exact: true }).selectOption('rebase');
  await drawer.getByRole('button', { name: '更新项目', exact: true }).click();
  await expect(drawer.getByLabel('整合方式', { exact: true })).toHaveCount(1);
  await expect(drawer.getByLabel('整合方式', { exact: true })).toHaveValue('rebase');
  expect((await drawer.locator('.git-menu').boundingBox())!.width).toBeLessThanOrEqual(400);
  await screenshot(page, info, 'git-update');
  await drawer.getByRole('button', { name: '执行 更新项目', exact: true }).click();
  // Wait for the in-progress status to disappear as well as the final notice to appear.
  await expect(drawer.getByRole('status')).toHaveText(['更新完成，本地修改已保留。']);
  await drawer.getByRole('button', { name: '拉取 Pull', exact: true }).click();
  await expect(drawer.getByLabel('整合方式', { exact: true })).toHaveCount(1);
  await drawer.getByLabel('整合方式', { exact: true }).selectOption('rebase');
  await drawer.getByRole('button', { name: '执行 拉取 Pull', exact: true }).click();
  await expect(drawer.getByRole('status')).toHaveText(['更新完成，本地修改已保留。']);
  await drawer.getByRole('button', { name: '推送 Push', exact: true }).click();
  await drawer.getByRole('button', { name: '执行 推送 Push', exact: true }).click();
  await expect(drawer.getByRole('status')).toHaveText('推送完成');
  const actions = (await state(request)).operations.filter(op => op.operation === 'guiGitAction');
  expect(actions.map(op => op.action)).toEqual(['switch', 'fetch', 'update', 'pull', 'push']);
  expect(actions.find(op => op.action === 'update')?.strategy).toBe('rebase');
  expect(actions.find(op => op.action === 'pull')?.strategy).toBe('rebase');
  await drawer.getByRole('button', { name: desktop ? '关闭详情抽屉' : '关闭 Git', exact: true }).click();
  await openChatTool(page, '终端');
  const terminal = desktop
    ? page.getByRole('region', { name: '终端', exact: true })
    : page.getByRole('dialog', { name: '远程终端', exact: true });
  await expect(terminal).toBeVisible();
  await expect(page.locator('.xterm-rows')).toContainText('Remote shell ready');
});

test('remote Git file actions send only the confirmed files', async ({ page, request }) => {
  await request.post(`${fixtureUrl}/test/reset`);
  await login(page); await connect(page); await openChatList(page);
  await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
  await openChatTool(page, 'Git');
  const drawer = page.getByRole('dialog', { name: 'Git', exact: true });
  await drawer.getByRole('checkbox', { name: '选择 src/app.ts', exact: true }).check();
  await drawer.getByRole('button', { name: '回退所选文件', exact: true }).click();
  await page.getByRole('dialog', { name: '回退文件', exact: true })
    .getByRole('button', { name: '确认回退', exact: true }).click();
  await expect(drawer.getByRole('checkbox', { name: '选择 src/app.ts', exact: true })).toHaveCount(0);
  const newFile = drawer.getByRole('button', { name: '查看 新文件 [1].txt', exact: true });
  // Finish locating the row before opening a context menu, which dismisses itself on scroll.
  await newFile.scrollIntoViewIfNeeded();
  await newFile.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '删除文件', exact: true }).click();
  await page.getByRole('dialog', { name: '删除文件', exact: true })
    .getByRole('button', { name: '确认删除', exact: true }).click();
  await expect(drawer.getByRole('button', { name: '查看 新文件 [1].txt', exact: true })).toHaveCount(0);
  const actions = (await state(request)).operations.filter(operation => operation.operation === 'guiGitFileAction');
  expect(actions.map(action => ({ action: action.action, files: action.files }))).toEqual([
    { action: 'rollback', files: [{ path: 'src/app.ts', version: 'app-v1' }] },
    { action: 'delete', files: [{ path: '新文件 [1].txt', version: 'new-v1' }] },
  ]);
  await expect(drawer.getByRole('button', { name: '查看 README.md', exact: true })).toBeVisible();
  const selected = drawer.getByRole('checkbox', { name: '选择 README.md', exact: true });
  await selected.check();
  const folder = drawer.getByRole('button', { name: '展开或收起 src/chat', exact: true });
  await folder.click();
  await folder.scrollIntoViewIfNeeded();
  await folder.click({ button: 'right' });
  await page.getByRole('menuitem', { name: '提交文件夹内改动', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '提交 2 个文件', exact: true });
  await expect(dialog.locator('li')).toHaveText(['src/chat/tools.ts', 'src/chat/menu.ts']);
  await dialog.getByRole('textbox', { name: '提交说明', exact: true }).fill('提交文件夹改动');
  await dialog.getByRole('button', { name: '提交', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(folder).toHaveCount(0);
  await expect(selected).toBeChecked();
  const commit = (await state(request)).operations.find(operation => operation.operation === 'guiGitCommit');
  expect(commit?.files).toEqual([
    { path: 'src/chat/tools.ts', version: 'tools-v1' }, { path: 'src/chat/menu.ts', version: 'menu-v1' },
  ]);
});
