import { expect, type Page } from '@playwright/test';
import { navigate } from './chat-helpers';

export const builtinSprite = '.companion-pet-sprite[data-appearance="builtin"]';

export async function petSettings(page: Page) {
  await navigate(page, '设置');
  await page.getByRole('region', { name: '宠物', exact: true })
    .getByRole('button', { name: '宠物', exact: true }).click();
  return page.getByRole('dialog', { name: '宠物', exact: true });
}

export async function loadedBuiltinSprite(page: Page) {
  const portrait = page.locator(builtinSprite);
  await expect(portrait).toBeVisible();
  return portrait.evaluate(async element => {
    const match = /^url\("(.*)"\)$/.exec(getComputedStyle(element).backgroundImage);
    if (!match) throw new Error('Missing built-in pet image');
    const image = new Image();
    image.src = match[1];
    await image.decode();
    return image.currentSrc;
  });
}
