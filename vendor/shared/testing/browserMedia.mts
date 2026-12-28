import { expect, type Page, type TestInfo } from '@playwright/test';

async function playStream(player: HTMLVideoElement) {
  const canvas = document.createElement('canvas');
  canvas.width = 640; canvas.height = 360;
  const context = canvas.getContext('2d')!;
  const stream = canvas.captureStream(10);
  const sound = new AudioContext().createMediaStreamDestination().stream;
  stream.addTrack(sound.getAudioTracks()[0]);
  player.srcObject = stream;
  const embedded = document.querySelector('iframe')!.contentDocument!.querySelector('audio')!;
  embedded.srcObject = sound;
  const playing = Promise.all([player.play(), embedded.play()]);
  const colors = ['#e7e7e7', '#e5cc65', '#6ec6c5', '#69ad80', '#a889bd', '#cf6d6b', '#5b7db2', '#202c40'];
  colors.forEach((color, i) => { context.fillStyle = color; context.fillRect(i * 80, 0, 80, 360); });
  await playing;
}

/** Exercise the real retained sidebar with a local camera-free stream and a nested player. */
export async function verifyBrowserMedia(page: Page, info: TestInfo, entry: string) {
  await page.route('**/preview-site/guide', route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><title>视频播放测试</title>
      <style>body { margin: 6%; color: #253247; font: 16px system-ui }
        video { display: block; width: 100%; border-radius: 8px } iframe { border: none; width: 100%; height: 72px }
      </style>
      <h2>视频播放测试</h2><video playsinline controls></video>
      <iframe srcdoc="<audio controls></audio>"></iframe><label>备注 <input></label>`,
  }));
  await page.goto(entry, { waitUntil: 'domcontentloaded' });
  await page.getByRole('link', { name: '使用指南' }).click();
  const browser = page.locator('.website-preview-browser');
  const frame = browser.locator('iframe[data-browser-frame]').contentFrame();
  const video = frame.locator('video');
  const audio = frame.locator('iframe').contentFrame().locator('audio');
  await frame.getByRole('textbox').fill('保留此页内容');
  await video.evaluate(playStream);
  await expect(video).toHaveJSProperty('paused', false);
  await expect(audio).toHaveJSProperty('paused', false);
  await expect(video).toHaveJSProperty('videoWidth', 640);
  const screenshot = (state: string) => page.screenshot({ path: info.outputPath(`media-${state}.png`),
    animations: 'disabled', caret: 'initial' });
  await screenshot('playing');
  await page.getByRole('button', { name: '最小化详情抽屉' }).click();
  await expect(video).toHaveJSProperty('paused', true);
  await expect(audio).toHaveJSProperty('paused', true);
  await audio.evaluate((player: HTMLAudioElement) => player.play().catch(() => {}));
  await expect(audio).toHaveJSProperty('paused', true);
  await page.getByRole('button', { name: '恢复预览', exact: true }).click();
  await expect(frame.getByRole('textbox')).toHaveValue('保留此页内容');
  await expect(video).toHaveJSProperty('paused', true);
  await screenshot('paused');
  await video.evaluate((player: HTMLVideoElement) => player.play());
  await expect(video).toHaveJSProperty('paused', false);
  const child = page.frames().find(target => target.url().endsWith('/preview-site/guide'))!;
  await browser.locator('.pm-browser-tab.active > button:last-child').click();
  await expect.poll(() => child.isDetached()).toBe(true);
  await expect(browser).toBeHidden();
  await screenshot('closed');
}
