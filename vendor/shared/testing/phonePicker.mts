import { expect, type Locator, type Page } from '@playwright/test';

export async function checkHostPickerAlignment(menu: Locator) {
  await expect(menu.locator('[data-phone-id]').first()).toBeVisible();
  await expect(menu.locator('[data-agent-for]').first()).toBeVisible();
  const columns = await menu.evaluate(list => {
    const centers = (selector: string) => Array.from(list.querySelectorAll(selector), element => {
      const { left, width } = element.getBoundingClientRect();
      return left + width / 2;
    });
    return {
      icons: centers('.lucide-laptop, button > i > svg:first-child'),
      names: Array.from(list.querySelectorAll('.computer-identity'), el => el.getBoundingClientRect().left),
      arrows: centers('.lucide-chevron-right'),
    };
  });
  for (const [column, positions] of Object.entries(columns)) {
    expect(positions.length, column).toBeGreaterThan(1);
    expect(Math.max(...positions) - Math.min(...positions), column).toBeLessThan(1);
  }
}

export async function checkDeviceLinks(list: Locator, connectedNames: string[]) {
  const linked = list.locator('button[data-device-link="true"]');
  const unlinked = list.locator('button[data-device-link="false"]');
  await expect(linked).toHaveCount(connectedNames.length);
  await expect(linked).toContainText(connectedNames);
  await expect(list.locator('[data-device-link="false"] ~ [data-device-link="true"]')).toHaveCount(0);
  for (const group of [linked, unlinked]) {
    const icon = group.first().locator('i > svg');
    await expect(icon.first()).toHaveCSS('width', '24px');
    await expect(icon.last()).toHaveCSS('width', '8px');
    await expect(icon.last()).toHaveCSS('height', '8px');
  }
}

async function holdDeviceRow(row: Locator, held: () => Promise<void>) {
  const pointer = await row.page().context().newCDPSession(row.page());
  const bounds = (await row.boundingBox())!;
  const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  try {
    await pointer.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await held();
  } finally {
    await pointer.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pointer.detach();
  }
}

export async function checkUnlinkedDevice(row: Locator) {
  const page = row.page();
  const action = page.getByRole('menuitem', { name: '断开连接', exact: true });
  await expect(row).toHaveAttribute('data-device-link', 'false');
  await row.click({ button: 'right' });
  await expect(action).toHaveCount(0);
  // Wait beyond the 500ms long-press threshold to check that releasing it does not select this row.
  await holdDeviceRow(row, () => page.waitForTimeout(650));
  await expect(action).toHaveCount(0);
  await expect(row).toBeVisible();
  await expect(row).toHaveAttribute('data-device-link', 'false');
}

export async function openDeviceDisconnect(row: Locator, gesture: 'click' | 'touch' | 'keyboard') {
  const page = row.page();
  const action = page.getByRole('menuitem', { name: '断开连接', exact: true });
  await expect(row).toHaveAttribute('data-device-link', 'true');
  // The opening popover focuses its search field. Let that finish before targeting a scrolled row.
  await waitForPicker(row);
  await row.scrollIntoViewIfNeeded();
  if (gesture === 'click') await row.click({ button: 'right' });
  if (gesture === 'keyboard') {
    await row.focus();
    await expect(row).toBeFocused();
    await expect(row).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Shift+F10');
  }
  if (gesture === 'touch') await holdDeviceRow(row, () => expect(action).toBeVisible());
  await waitForPicker(action);
  await expect(action).toBeInViewport({ ratio: 1 });
  return action;
}

/** Popovers can have layout and receive focus while an ancestor is still transparent. */
export async function waitForPicker(item: Locator) {
  await expect(item).toBeVisible();
  await expect.poll(() => item.evaluate(element => {
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (Number(getComputedStyle(node).opacity) < 0.99) return false;
      if (node.getAnimations().some(animation => animation.playState === 'running')) return false;
    }
    return true;
  })).toBe(true);
}

export async function checkPickerCaret(button: Locator, field: Locator) {
  await expect(button).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await expect(field).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await field.fill('Pixel');
  await expect(field).toHaveValue('Pixel');
}

export async function scrollPicker(page: Page, list: Locator) {
  const last = list.getByRole('button').last();
  const { overflow, width } = await list.evaluate(el => ({
    overflow: el.scrollHeight > el.clientHeight,
    width: getComputedStyle(el, '::-webkit-scrollbar').width,
  }));
  expect(width).toBe('8px');
  if (overflow) {
    await list.hover();
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => list.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 2)).toBe(true);
  }
  if (await last.count()) await expect(last).toBeInViewport();
}

/** The existing account popup exposes the same two steps as the main host selector. */
export async function checkAccountPhoneMenu(page: Page, capture: (name: string) => Promise<unknown>) {
  await page.getByRole('button', { name: /^切换 GUI 账户：/ }).click();
  await page.getByRole('button', { name: '切换设备', exact: true }).click();
  const devices = page.getByRole('region', { name: '设备列表' });
  const phone = devices.getByRole('button', { name: '为 Pixel 9 选择操作电脑' });
  await waitForPicker(phone);
  await capture('account-devices');
  await scrollPicker(page, devices);
  await capture('account-last');
  await phone.click();
  const hosts = page.getByRole('region', { name: '选择操作电脑' });
  await expect(hosts).toBeVisible();
  await expect(hosts.getByRole('button', { name: /备用电脑|Offline PC/ })).toBeDisabled();
  await capture('account-operators');
  await hosts.getByRole('button').first().press('Escape');
  await expect(phone).toBeFocused();
  await phone.press('Escape');
  await expect(devices).toBeHidden();
  await page.keyboard.press('Escape');
}
