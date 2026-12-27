import { expect, test, type Page } from '@playwright/test';
import type { desktopTest } from './remote-desktop-fixture';
import { exitFullscreenForResize, waitForDesktopVideo } from './remote-desktop-viewport';

declare global { interface Window {
  desktopTest: typeof desktopTest;
  desktopStatsFixture: { missing: boolean; channel?: RTCDataChannel };
} }

test.beforeEach(async ({ page }) => {
  const fixture = process.env.DESKTOP_RELAY_TEST_ICE;
  if (!fixture) return;
  await page.addInitScript(iceServers => { window.desktopRelayFixture = { iceServers }; }, JSON.parse(fixture));
});

async function injectMissingStats(page: Page) {
  await page.addInitScript(() => {
    window.desktopStatsFixture = { missing: true };
    // Some clients cannot sample RTC stats; exercise host payloads without local measurements overwriting them.
    RTCPeerConnection.prototype.getStats = async () => new Map() as RTCStatsReport;
    const send = RTCDataChannel.prototype.send;
    Object.defineProperty(RTCDataChannel.prototype, 'send', { value: function(this: RTCDataChannel, data: unknown) {
      if (typeof data === 'string') {
        const message: Record<string, unknown> = JSON.parse(data);
        if (message.kind === 'stats') {
          window.desktopStatsFixture.channel = this;
          const missing = window.desktopStatsFixture.missing;
          data = JSON.stringify({ ...message, rttMs: missing ? null : 24, decodeMs: missing ? null : 3,
            captureMethod: 'DXGI', videoCodec: 'h265', hardwareEncoding: true, hardwareDecoding: true,
            lossPercent: missing ? null : 0, receivedFps: missing ? null : 30,
            receivedBitrate: missing ? null : 2_000_000 });
        }
      }
      return Reflect.apply(send, this, [data]);
    } });
  });
}

test('pairs a host sample with decoded and displayed video sizes after resizing', async ({ page }, info) => {
  await page.goto('e2e/remote-desktop-harness.html?video-sample');
  await page.getByRole('button', { name: '打开工具' }).click();
  await page.getByRole('button', { name: '远程桌面', exact: true }).click();
  const video = await waitForDesktopVideo(page);
  await exitFullscreenForResize(page);
  const checkOutput = async (after: number) => {
    await expect.poll(() => video.evaluate((element: HTMLVideoElement, previous: number) => {
      const sample = window.desktopTest.videoDiagnostics.at(-1);
      const rect = element.getBoundingClientRect();
      return sample?.videoSide === 'receiver' && (sample.videoSample ?? 0) > previous
        && sample.videoWidth === element.videoWidth && sample.videoHeight === element.videoHeight
        && Math.abs((sample.renderWidth ?? 0) - rect.width * devicePixelRatio) <= 1
        && Math.abs((sample.renderHeight ?? 0) - rect.height * devicePixelRatio) <= 1;
    }, after), { timeout: 15_000 }).toBe(true);
  };
  await checkOutput(1000);
  const first = await page.evaluate(() => window.desktopTest.videoDiagnostics.at(-1)!);
  if (process.env.DESKTOP_RELAY_TEST_ICE) {
    expect(first.mode).toBe('relay');
    expect(first.videoProtocol).toBe(process.env.DESKTOP_RELAY_TEST_PROTOCOL);
  }
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width: Math.round(width * 0.8), height: Math.round(height * 0.8) });
  await checkOutput(first.videoSample!);
  const resized = await page.evaluate(() => window.desktopTest.videoDiagnostics.at(-1)!);
  expect(resized.renderWidth).toBeLessThan(first.renderWidth!);
  await page.screenshot({ path: info.outputPath('video-output-resized.png') });
});

test('keeps video and controls usable through null stats and automatic reconnection', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await injectMissingStats(page);
  await page.goto('e2e/remote-desktop-harness.html');
  await page.getByRole('button', { name: '打开工具' }).click();
  await page.getByRole('button', { name: '远程桌面', exact: true }).click();
  const video = await waitForDesktopVideo(page);
  const stats = page.getByLabel('连接状态', { exact: true });
  await expect(page.locator('.rd-status')).not.toBeVisible();
  await expect(stats).toContainText(/[1-9]\d* × [1-9]\d*/);
  await expect(stats).toContainText('— ms 延迟');
  await expect(stats).toContainText('— Mbps');
  await expect(stats).toContainText(/DXGI · H265$/);
  expect(await stats.evaluate(element => element.getBoundingClientRect().width)).toBeLessThanOrEqual(400);
  const playedFrames = () => video.evaluate((el: HTMLVideoElement) => el.getVideoPlaybackQuality().totalVideoFrames);
  const frames = await playedFrames();
  await expect.poll(playedFrames).toBeGreaterThan(frames + 5);
  await page.evaluate(() => window.desktopStatsFixture.channel!.close());
  await expect.poll(() => page.evaluate(() => window.desktopTest.captures), { timeout: 15_000 }).toBe(2);
  await expect.poll(playedFrames).toBeGreaterThan(5);
  await expect(page.locator('.rd-status')).not.toBeVisible();
  await expect(stats).toContainText(/[1-9]\d* × [1-9]\d*/);
  await expect(stats).toContainText('— ms 延迟');
  await page.screenshot({ path: info.outputPath('reconnected-missing-stats.png') });
  await page.evaluate(() => { window.desktopStatsFixture.missing = false; });
  await expect(stats).toContainText('24 ms 延迟');
  await expect(stats).toContainText('2.0 Mbps');
  await page.getByRole('button', { name: '显示桌面', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.desktopTest.inputs.length)).toBeGreaterThan(0);
  await page.getByRole('button', { name: '关闭连接状态' }).click();
  await expect(stats).not.toBeVisible();
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '远程桌面' })).not.toBeVisible();
  await expect.poll(() => page.evaluate(() => window.desktopTest.closed)).toBe(2);
  expect(errors).toEqual([]);
});
