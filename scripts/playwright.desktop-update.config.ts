import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '../e2e', testMatch: '**/desktop-update.pw.ts', workers: 1, timeout: 120_000,
  outputDir: '../../../.codex-tmp/desktop-update-results', reporter: 'list',
  use: {
    launchOptions: testBrowserLaunchOptions({
      args: ['--enable-caret-browsing', '--blink-settings=caretBrowsingEnabled=true'],
      ignoreDefaultArgs: ['--hide-scrollbars'],
    }),
    baseURL: 'http://127.0.0.1:1427/web/', locale: 'zh-CN', headless: true,
    screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'mobile', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
  ],
  webServer: [
    { cwd: '..',
      command: 'node e2e/desktop-update-fixture.mjs',
      url: 'http://127.0.0.1:1459', reuseExistingServer: true },
    { cwd: '..', command: 'npx vite --config scripts/vite.config.ts --host 127.0.0.1 --port 1427 --strictPort',
      url: 'http://127.0.0.1:1427/web/', reuseExistingServer: true },
  ],
});
