import { expect, test, type Page } from '@playwright/test';

const longProject = '仓储管理系统-移动客户端-长项目名称单行显示验证';
const longBranch = 'feature/warehouse-mobile-client-with-a-very-long-branch-name';

test('fetches and switches remote branches in an existing idle chat without clearing the draft', async ({ page }) => {
  await page.goto('e2e/mobile-project-picker-harness.html?thread=idle');
  const trigger = page.getByRole('button', { name: '切换分支 · main' });
  await trigger.click();
  const sheet = page.locator('.chat-project-branch-sheet');
  await expect(sheet.getByRole('heading', { name: '远程分支' })).toBeVisible();
  await expect(sheet.getByRole('button', { name: /origin\/feature\/search/ })).toBeEnabled();
  await sheet.getByRole('button', { name: '获取 Fetch' }).click();
  await sheet.getByRole('button', { name: /origin\/fix\/layout/ }).click();
  const switched = page.getByRole('button', { name: '切换分支 · fix/layout' });
  await expect(switched).toBeEnabled();
  await switched.click();
  await expect(sheet.getByRole('button', { name: /origin\/fix\/layout/ })).toBeDisabled();
  await expect(sheet.getByRole('button', { pressed: true })).toHaveCount(1);
  await sheet.getByRole('button', { name: 'main', exact: true }).click();
  await expect(trigger).toBeEnabled();
  await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留这条尚未发送的消息');
});

test('retains the branch control when rotating a phone to landscape', async ({ page }) => {
  await page.goto('e2e/mobile-project-picker-harness.html?thread=idle');
  const trigger = page.getByRole('button', { name: '切换分支 · main' });
  await expect(trigger).toBeVisible();
  await page.setViewportSize({ width: 820, height: 390 });
  await trigger.click();
  await page.getByRole('button', { name: 'release', exact: true }).click();
  await expect(page.getByRole('button', { name: '切换分支 · release' })).toBeVisible();
});

test('existing conversation keeps its branch on a refused checkout and can retry when idle', async ({ page }) => {
  await page.goto('e2e/mobile-project-picker-harness.html?thread=running');
  const trigger = page.getByRole('button', { name: '切换分支 · main' });
  await expect(trigger).toBeDisabled();
  await page.goto('e2e/mobile-project-picker-harness.html?thread=idle');
  await trigger.click();
  await page.evaluate(() => {
    (window as unknown as { projectPickerFixture: { failCheckout: boolean } }).projectPickerFixture.failCheckout = true;
  });
  const release = page.getByRole('button', { name: 'release', exact: true });
  await release.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(trigger).toHaveText('main');
  await release.click();
  await expect(page.getByRole('button', { name: '切换分支 · release' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留这条尚未发送的消息');
});

for (const width of [320, 390]) {
  for (const dark of [false, true]) {
    const font = width === 320 ? 20 : 14;
    const mode = dark ? 'dark' : 'light';
    test(`single-line branch and project share space at ${width}px in ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`e2e/mobile-project-picker-harness.html?font=${font}${dark ? '&dark' : ''}`);
      const project = page.getByRole('button', { name: '选择项目', exact: true });
      const branch = page.locator('.chat-project-branch');
      const sheet = page.locator('.chat-project-branch-sheet');
      const screenshot = (state: string) => page.screenshot({
        path: `../../.codex-tmp/project-branch/web-${mode}-${width}-${state}.png`, animations: 'disabled',
      });
      await expect(branch).toHaveText('main');
      await branch.click();
      const viewport = sheet.locator('.adaptive-sheet-content');
      expect(await viewport.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
      await screenshot('short-list');
      await sheet.getByRole('button', { name: longBranch, exact: true }).click();
      if (width === 390) expect((await branch.boundingBox())!.width).toBeGreaterThan((await project.boundingBox())!.width);
      await screenshot('long-branch');
      await project.click();
      await page.locator('.chat-project-options').getByRole('button', { name: new RegExp(longProject) }).click();
      await expect(project).toHaveText(longProject);
      await expect(branch).toHaveText(longBranch);
      const left = (await project.boundingBox())!, right = (await branch.boundingBox())!;
      expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
      expect(left.y).toBe(right.y);
      expect(left.x + left.width).toBeLessThan(right.x);
      for (const label of [project.locator('span'), branch.locator('span')]) {
        await expect(label).toHaveCSS('text-overflow', 'ellipsis');
        await expect(label).toHaveCSS('white-space', 'nowrap');
        expect(await label.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
      }
      await screenshot('both-long');
      await branch.click();
      await expect(sheet.getByRole('button', { name: longBranch, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(sheet.getByRole('button', { name: /worktree/ })).toBeDisabled();
      await screenshot('list');
      await viewport.hover();
      await page.mouse.wheel(0, 2000);
      const last = sheet.getByRole('button', { name: 'topic/change-20', exact: true });
      await expect(last).toBeInViewport();
      await last.click();
      await expect(branch).toHaveText('topic/change-20');
      await branch.click();
      await sheet.getByRole('button', { name: 'main', exact: true }).click();
      await expect(branch).toHaveText('main');
      expect((await project.boundingBox())!.width).toBeGreaterThan((await branch.boundingBox())!.width);
      await screenshot('switched');
      await project.click();
      await page.locator('.chat-project-options').getByRole('button', { name: /^Projects/ }).click();
      await expect(branch).toHaveCount(0);
      await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留这条尚未发送的消息');
    });
  }
}

async function open(page: Page, parameters = '') {
  await page.goto(`e2e/mobile-project-picker-harness.html${parameters}`);
  await page.getByRole('button', { name: '选择项目', exact: true }).click();
  await page.getByRole('button', { name: '新建项目', exact: true }).click();
  await expect(page.getByRole('button', { name: '使用此文件夹', exact: true })).toBeEnabled();
}

async function computer(page: Page) {
  await page.getByRole('button', { name: '文件夹地址', exact: true }).click();
  await page.getByRole('button', { name: '此电脑', exact: true }).click();
}

for (const appearance of [{ name: 'dark', query: '?dark', width: 390, height: 844 },
  { name: 'light', query: '', width: 390, height: 844 },
  { name: 'small-large-font', query: '?dark&font=20', width: 320, height: 740 }]) {
  test(`${appearance.name}: phone folder picker, fixed footer and no-project selection`, async ({ page }) => {
    await page.setViewportSize(appearance);
    await open(page, appearance.query);
    await expect(page.locator('.mobile-project-entry')).toHaveCount(6);
    await expect(page.getByText('选择项目位置', { exact: true })).toBeVisible();
    await expect(page.locator('.mobile-project-current')).toContainText('E:/Workspace');
    await expect(page.getByRole('button', { name: '使用此文件夹', exact: true })).toBeInViewport({ ratio: 1 });
    expect(await page.locator('.mobile-project-sheet').evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await expect(page.locator('.mobile-project-address')).toHaveCSS('border-top-style', 'solid');
    await page.screenshot({ path: `../../.codex-tmp/mobile-project-picker-${appearance.name}.png`, animations: 'disabled' });
    await page.getByRole('button', { name: '在当前文件夹中搜索', exact: true }).click();
    await page.getByRole('searchbox').fill('Apps');
    await expect(page.locator('.mobile-project-entry')).toHaveCount(1);
    await page.getByRole('searchbox').fill('no-such-folder');
    await expect(page.getByText('没有匹配的项目', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: '在当前文件夹中搜索', exact: true }).click();
    await page.getByRole('button', { name: '文档', exact: true }).click();
    await expect(page.locator('.mobile-project-current')).toContainText('D:/Cloud/Documents');
    await page.getByRole('button', { name: '最近', exact: true }).click();
    await expect(page.getByRole('button', { name: '使用此文件夹' })).toBeDisabled();
    await page.locator('.mobile-project-entry').getByText('Workspace', { exact: true }).click();
    await computer(page);
    await expect(page.getByRole('button', { name: '使用此文件夹' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '新建文件夹', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'E:', exact: true }).click();
    await page.getByRole('button', { name: 'Workspace', exact: true }).click();
    await page.getByRole('button', { name: 'Apps', exact: true }).click();
    await page.getByRole('button', { name: '使用此文件夹', exact: true }).click();
    await expect(page.getByTestId('chosen-project')).toHaveText('E:/Workspace/Apps');
    await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留这条尚未发送的消息');
    await page.getByRole('button', { name: '选择项目', exact: true }).click();
    const create = await page.getByRole('button', { name: '新建项目', exact: true }).boundingBox();
    const choices = await page.locator('.chat-project-choices').boundingBox();
    expect(create!.width).toBeCloseTo(choices!.width, 0);
    await page.screenshot({ path: `../../.codex-tmp/mobile-project-choices-${appearance.name}.png`, animations: 'disabled' });
    await page.getByRole('button', { name: '未归属项目', exact: true }).click();
    await expect(page.getByTestId('chosen-project')).toBeEmpty();
    await expect(page.getByRole('textbox', { name: '聊天消息' })).toHaveValue('保留这条尚未发送的消息');
  });
}

test('creates folders with validation and retries, recovers from a read error', async ({ page }) => {
  await open(page, '?dark');
  await page.getByRole('button', { name: '新建文件夹', exact: true }).click();
  const name = page.getByRole('textbox', { name: '名称', exact: true });
  await name.fill('../escape');
  await expect(page.getByRole('button', { name: '确定', exact: true })).toBeDisabled();
  await name.fill('新建中文项目');
  await page.evaluate(() => {
    (window as unknown as { projectPickerFixture: { failCreate: boolean } }).projectPickerFixture.failCreate = true;
  });
  await page.getByRole('button', { name: '确定', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: '确定', exact: true }).click();
  await expect(page.locator('.mobile-project-current')).toContainText('E:/Workspace/新建中文项目');
  await page.getByRole('button', { name: '返回上一级', exact: true }).click();
  await page.evaluate(() => {
    (window as unknown as { projectPickerFixture: { failRead: boolean } }).projectPickerFixture.failRead = true;
  });
  await page.getByRole('button', { name: 'Apps', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: '使用此文件夹' })).toBeDisabled();
  await page.getByRole('button', { name: '返回上一级', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Apps', exact: true })).toBeVisible();
});
