import { expect, type Page, type TestInfo } from '@playwright/test';

type Host = { page: Page; info: TestInfo; phone?: boolean; prefix: string; selection?: string };
const newProject = '新建 Git 项目';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const action = (page: Page) => button(page, '克隆仓库').last();
const url = (page: Page) => page.locator('#git-project-url');
const directory = (page: Page) => page.locator('#git-project-directory');

async function shot({ page, info, prefix }: Host, state: string) {
  if (state !== 'menu') {
    const overflow = await page.locator('fieldset:visible').first().evaluate(node => {
      const form = node.parentElement!;
      const modal = form.closest('.ant-modal-body');
      const extraScroll = modal && getComputedStyle(modal).overflowX === 'auto'
        && modal.scrollWidth > modal.clientWidth + 1;
      return Boolean(extraScroll || form.scrollWidth > form.clientWidth + 1);
    });
    expect(overflow, prefix + '-' + state + ' should fit horizontally').toBe(false);
  }
  await page.screenshot({ path: info.outputPath(prefix + '-' + state + '.png'), animations: 'disabled',
    caret: 'initial' });
}

export async function openProjectMenu(page: Page, phone = false) {
  if (phone) return button(page, '选择项目').click();
  const menu = page.locator('button[aria-haspopup="menu"]:visible').first();
  const more = page.locator('[data-project-bar] button[aria-haspopup="dialog"]:visible').first();
  await menu.or(more).first().waitFor({ state: 'visible' });
  if (await more.isVisible() && !(await menu.isVisible())) await more.click();
  await menu.click();
}

async function open(host: Host, capture = false) {
  const { page, phone } = host;
  await openProjectMenu(page, phone);
  const git = button(page, newProject);
  await expect(git).toBeVisible();
  expect(await git.evaluate(node => node.previousElementSibling?.textContent)).toBe('新建项目');
  await expect(git).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  if (capture) await shot(host, 'menu');
  await git.click();
  await expect(url(page)).toBeVisible();
  await expect(action(page)).toBeDisabled();
  await expect(url(page)).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  const clipped = await url(page).evaluate(node => {
    const parent = node.closest('fieldset')!;
    return parent.scrollWidth > parent.clientWidth + 1;
  });
  expect(clipped).toBe(false);
}

async function login(host: Host) {
  const { page } = host;
  const address = url(page);
  await address.fill('https://token@github.com/studio/private.git');
  await expect(action(page)).toBeDisabled();
  await expect(button(page, '测试连接')).toBeDisabled();
  await address.fill('https://github.com/studio/private.git');
  await expect(directory(page)).toHaveValue(/[\\/]private$/);
  await shot(host, 'clone');
  await button(page, '测试连接').click();
  const token = page.getByLabel('访问令牌或密码', { exact: true });
  await expect(token).toBeVisible();
  await expect(token).toHaveAttribute('type', 'password');
  await token.fill('denied');
  await button(page, '测试连接').click();
  await expect(page.getByRole('alert')).toContainText('未获授权');
  await expect(token).toHaveValue('');
  await token.fill('fixture');
  await button(page, '测试连接').click();
  await expect(page.getByText('连接成功，可以访问此仓库。')).toBeVisible();
  await page.getByRole('checkbox', { name: /记住此仓库/ }).check();
  await token.focus();
  await shot(host, 'https');
  await directory(page).fill('D:/projects/atlas');
  await address.fill('https://another.example/studio/atlas.git');
  await expect(token).toHaveCount(0);
  await expect(directory(page)).toHaveValue('D:/projects/atlas');
  await button(page, '登录').click();
  await expect(token).toHaveValue('');
  await address.fill('git@gitlab.com:studio/atlas.git');
  await button(page, '登录').click();
  await page.getByLabel('私钥文件路径', { exact: true }).fill('~/.ssh/id_ed25519');
  await page.getByLabel('密钥口令（可选）', { exact: true }).fill('fixture');
  await shot(host, 'ssh');
  await button(page, '测试连接').click();
  await expect(button(page, '信任并继续')).toBeVisible();
  await shot(host, 'fingerprint');
  await button(page, '信任并继续').click();
  await expect(page.getByText('连接成功，可以访问此仓库。')).toBeVisible();
}

async function accounts(host: Host) {
  const { page } = host;
  await button(page, 'GitLab').click();
  const token = page.getByLabel('个人访问令牌', { exact: true });
  await token.fill('fixture');
  await shot(host, 'gitlab');
  await button(page, 'GitHub').click();
  await expect(token).toHaveValue('');
  await shot(host, 'github');
  await button(page, '通过浏览器登录 GitHub').click();
  await expect(page.getByText('DEMO-CODE')).toBeVisible();
  await shot(host, 'device');
  await button(page, '取消').click();
  await expect(page.getByText('操作已取消。')).toBeVisible();
  await token.fill('fixture');
  await button(page, '登录').click();
  await expect(button(page, '加载更多仓库')).toBeVisible();
  const list = button(page, '加载更多仓库').locator('..');
  expect(await list.evaluate(node => node.scrollHeight > node.clientHeight)).toBeTruthy();
  await list.hover();
  await page.mouse.wheel(0, 1500);
  await expect(button(page, '加载更多仓库')).toBeInViewport();
  await shot(host, 'more');
  await button(page, '加载更多仓库').click();
  const search = page.getByLabel('搜索仓库', { exact: true });
  await search.fill('atlas');
  await page.getByRole('button', { name: /atlas-android/ }).click();
  await expect(directory(page)).toHaveValue('D:/projects/atlas');
  await expect(action(page)).toBeEnabled();
  await shot(host, 'repos');
}

export async function legacyGitProjectJourney(host: Host) {
  const { page } = host;
  await open(host);
  const dismissControls = page.locator('.mobile-popup:visible').filter({ has: url(page) })
    .locator('.sheet-header .sheet-close, .sheet-drag-handle[role="button"]');
  if (host.phone) await expect(dismissControls).toHaveCount(2);
  const refresh = button(page, '刷新状态');
  const cancel = button(page, '取消');
  await url(page).fill('https://example.org/studio/legacy-slow.git');
  await action(page).click();
  await expect(page.getByText(/42%/)).toBeVisible();
  await expect(url(page)).toBeDisabled();
  if (host.phone) await expect(dismissControls).toHaveCount(0);
  await expect(refresh).toBeInViewport();
  await refresh.focus();
  await page.keyboard.press('Escape');
  await expect(cancel).toBeEnabled();
  await shot(host, 'legacy-running');
  if (host.phone) {
    const connect = (ready: boolean) => page.evaluate(value => {
      const host = window as unknown as { projectPickerFixture: { setReady: (value: boolean) => void } };
      host.projectPickerFixture.setReady(value);
    }, ready);
    await connect(false);
    await expect(refresh).toBeDisabled();
    await expect(cancel).toBeDisabled();
    for (const control of [refresh, cancel]) await expect(control).toHaveCSS('opacity', '0.55');
    await expect(page.getByRole('alert')).toContainText('重新连接后查看结果');
    await shot(host, 'legacy-offline');
    await connect(true);
  } else await refresh.click();
  await expect(page.getByText(/84%/)).toBeVisible();
  await expect(cancel).toBeEnabled();
  await shot(host, 'legacy-refreshed');
  await cancel.click();
  await expect(page.getByText('操作已取消。')).toBeVisible();
  await expect(refresh).toHaveCount(0);
  if (host.phone) await expect(dismissControls).toHaveCount(2);
  await shot(host, 'legacy-cancelled');
  await url(page).fill('https://example.org/studio/legacy-reconnect.git');
  await action(page).click();
  await expect(page.getByRole('alert')).toContainText('连接中断');
  if (host.phone) await expect(dismissControls).toHaveCount(0);
  await expect(refresh).toBeInViewport();
  await expect(cancel).toBeEnabled();
  await shot(host, 'legacy-interrupted');
  await refresh.click();
  await expect(page.getByText(/42%/)).toBeVisible();
  await shot(host, 'legacy-recovered');
  await cancel.click();
  await expect(page.getByText('操作已取消。')).toBeVisible();
  await button(page, '测试连接').click();
  await expect(page.getByRole('alert')).toHaveText('连接已断开，请重新连接后查看结果。');
  await expect(refresh).toBeInViewport();
  await shot(host, 'legacy-test-interrupted');
  for (const percent of ['42%', '84%']) {
    await refresh.click();
    await expect(page.getByText('正在接收对象 · ' + percent)).toBeVisible();
  }
  await refresh.click();
  await expect(page.getByText('连接成功，可以访问此仓库。')).toBeVisible();
  await expect(refresh).toHaveCount(0);
  await shot(host, 'legacy-test-verified');
  await cancel.click();
}

export async function gitProjectJourney(host: Host) {
  const { page } = host;
  const chosen = page.getByTestId(host.selection ?? 'selected-project');
  await open(host, true);
  await login(host);
  await accounts(host);
  await action(page).click();
  await expect(page.getByText(/42%/)).toBeVisible();
  await shot(host, 'progress');
  await expect(chosen).toHaveText('D:/projects/atlas');
  await open(host);
  await button(page, '创建空仓库').click();
  await directory(page).fill('D:/projects/Work');
  await button(page, '创建仓库').click();
  await expect(page.getByText('目录不为空，请选择其他目录。')).toBeVisible();
  await directory(page).fill('D:/projects/example');
  await shot(host, 'empty');
  await button(page, '创建仓库').click();
  await expect(chosen).toHaveText('D:/projects/example');
  await legacyGitProjectJourney(host);
}
