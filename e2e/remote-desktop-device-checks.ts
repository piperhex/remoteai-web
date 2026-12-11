import type { expect as assert, Page, TestInfo } from '@playwright/test';

const windows = { platform: 'Windows', capabilities: ['screen-power', 'screen-power-status'] };
export const directoryComputers = [
  { ...windows, deviceId: 'office', name: 'Office PC', online: true },
  { ...windows, deviceId: 'studio', name: 'Studio PC', online: true },
  { ...windows, deviceId: 'home', name: 'Home PC', online: false },
  { ...windows, deviceId: 'legacy', name: 'Legacy PC', online: true, capabilities: [] },
  { ...windows, deviceId: 'linux', name: 'Linux PC', online: false, platform: 'Linux' },
];

export async function checkDirectoryActions(page: Page, info: TestInfo, expect: typeof assert) {
  const office = page.getByRole('button', { name: /Office PC/ });
  const home = page.getByRole('button', { name: /Home PC/ });
  const menu = page.getByRole('menu');
  const dialog = page.getByRole('dialog');
  const shot = async (name: string) => {
    const notices = page.locator('.adm-toast-mask:visible, .ant-message-notice:visible');
    await expect(notices).toHaveCount(0, { timeout: 7000 });
    const popup = name.endsWith('menu') ? page.locator('.rd-device-menu:visible:not([class*="-leave"])') : dialog;
    if (name !== 'directory') {
      await expect(popup).toBeVisible();
      await expect.poll(() => popup.evaluate(el => {
        const style = getComputedStyle(el);
        return style.opacity === '1' && style.transform === 'none' && el.getBoundingClientRect().width > 100;
      })).toBe(true);
    }
    await page.screenshot({ path: info.outputPath(name + '.png') });
  };
  const icon = office.locator('.rd-device-icon');
  await expect(icon).toHaveAttribute('data-screen-state', 'on');
  await expect(page.getByRole('button', { name: /Studio PC/ }).locator('.rd-device-icon'))
    .toHaveAttribute('data-screen-state', 'off');
  await expect(home.locator('.rd-device-icon')).not.toHaveAttribute('data-screen-state');
  await shot('directory');
  await office.click({ button: 'right' });
  const off = menu.getByRole('menuitem', { name: '关闭电脑屏幕' });
  await expect(off).toBeEnabled();
  await expect(menu.getByRole('menuitem', { name: '在线不可删除' })).toBeDisabled();
  await shot('online-menu');
  await off.click();
  await expect(dialog).toContainText('Office PC');
  await shot('screen-confirm');
  await dialog.getByRole('button', { name: /取\s*消/ }).click();
  await expect(dialog).toBeHidden();
  await expect(icon).toHaveAttribute('data-screen-state', 'on');
  await office.click({ trial: true });
  const bounds = (await office.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: bounds.x + 48, y: bounds.y + 35 }],
  });
  await expect(off).toBeVisible();
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await touch.detach();
  await off.click();
  await dialog.getByRole('button', { name: '关闭电脑屏幕' }).click();
  await expect(icon).toHaveAttribute('data-screen-state', 'off');
  await office.click({ button: 'right' });
  await shot('restore-menu');
  await menu.getByRole('menuitem', { name: '恢复电脑屏幕' }).click();
  await expect(icon).toHaveAttribute('data-screen-state', 'on');
  await office.focus();
  await office.press('Shift+F10');
  await menu.getByRole('menuitem', { name: '撤销无人值守授权' }).click();
  await expect(dialog).toContainText('Office PC');
  await shot('revoke-confirm');
  await dialog.getByRole('button', { name: '撤销授权' }).click();
  await expect(page.getByText('无人值守授权已撤销', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Legacy PC/ }).click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: /更新/ })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: /Linux PC/ }).click({ button: 'right' });
  await expect(menu.getByRole('menuitem')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await home.click({ button: 'right' });
  await expect(menu.getByRole('menuitem', { name: /显示器.*离线/ })).toBeDisabled();
  await shot('offline-menu');
  await menu.getByRole('menuitem', { name: '删除设备' }).click();
  await expect(dialog).toContainText('Home PC');
  await shot('remove-confirm');
  await dialog.getByRole('button', { name: '删除设备' }).click();
  await expect(home).toHaveCount(0);
}
