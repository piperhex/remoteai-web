import { defineConfig } from '@playwright/test';
import chatConfig from './playwright.chat.config';

export default defineConfig({
  ...chatConfig,
  testMatch: ['**/file-preview.pw.ts', '**/html-assets.pw.ts', '**/html-assets-deferred.pw.ts'],
  // Wait for Vite to compile the preview entry before the first navigation starts its timeout.
  webServer: Array.isArray(chatConfig.webServer) ? chatConfig.webServer.slice(1).map(server => ({
    ...server, url: new URL('e2e/file-preview-harness.tsx', server.url).href,
  })) : chatConfig.webServer,
  outputDir: '../../../.codex-tmp/web-file-preview-playwright',
  reporter: [['list']],
});
