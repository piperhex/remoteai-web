import { expect, type Page } from '@playwright/test';

export async function waitForDesktopVideo(page: Page) {
  const video = page.locator('video');
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.videoWidth)).toBeGreaterThan(0);
  return video;
}

/** Chromium rejects window resizing while the mobile viewer owns fullscreen. */
export async function exitFullscreenForResize(page: Page) {
  await page.evaluate(async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
  });
}
