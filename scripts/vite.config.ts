import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { boardsPlugin } from '../../../shared/boards/boardsPlugin';
import { notesPlugin } from '../../../shared/notes/notesPlugin';
import { workbookPlugin } from '../../../shared/workbooks/workbookPlugin';
import { imageEditorPlugin } from '../../../shared/chat/imageEditorPlugin';
import { fontSizePlugin } from '../../../shared/appearance/fontSizePlugin';
import { pdfAssetsPlugin } from '../../../shared/file-preview/pdfAssetsPlugin';
import { officeAssetsPlugin } from '../../../shared/file-preview/office/officeAssetsPlugin';
import { webVersionPlugin } from '../build/webVersionPlugin';

const currentDir = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, currentDir, "");
  const apiTarget = env.VITE_DEV_API_URL || "http://127.0.0.1:8080";
  return {
    plugins: [react(), notesPlugin(), imageEditorPlugin(), pdfAssetsPlugin(), webVersionPlugin(),
      officeAssetsPlugin(new URL('../../../packages/ppt/', import.meta.url)),
      boardsPlugin(new URL('../../../packages/excalidraw/', import.meta.url)),
      workbookPlugin(new URL('../../../packages/xlsx-viewer/', import.meta.url))],
    css: { postcss: { plugins: [fontSizePlugin()] } },
    clearScreen: false,
    resolve: { dedupe: ['react', 'react-dom', 'antd', 'antd-mobile', '@ant-design/cssinjs', '@remoteai/i18n'] },
    optimizeDeps: { include: ['pdfjs-dist/legacy/build/pdf.mjs'] },
    root: currentDir,
    base: env.VITE_WEB_BASE_PATH || "/web/",
    server: {
      port: 1422,
      host: "127.0.0.1",
      proxy: {
        "/auth": { target: apiTarget, ws: true },
        "/api/mailbox": apiTarget,
        "/api/v1/client-updates": { target: apiTarget, ws: true },
        "/api/v1/mind-maps": apiTarget,
        "/api/v1/notes": apiTarget,
        "/api/v1/boards": apiTarget,
        "/api/v1/workbooks": apiTarget,
        "/api/v1/discovery/clicks": apiTarget,
        "/api/v1/devices": apiTarget,
        "/api/v1/account/webhooks": apiTarget,
        "/api/v1/webhooks": apiTarget,
        "/sync": apiTarget,
        "/devices": apiTarget,
        "/admin/api": apiTarget,
        "/device-chat": { target: apiTarget, ws: true },
        "/device-switch": { target: apiTarget, ws: true },
      },
    },
    build: {
      outDir: resolve(currentDir, "dist"),
      emptyOutDir: true,
      assetsDir: "assets",
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          // Use fresh URLs for modules previously cached as immutable octet-stream responses.
          assetFileNames: ({ names }) => names.some(name => name.endsWith(".mjs"))
            ? "assets/modules/[name]-[hash][extname]"
            : "assets/[name]-[hash][extname]",
          manualChunks: {
            antd: ["antd", "antd-mobile"],
            icons: ["lucide-react"],
            redux: ["@reduxjs/toolkit", "react-redux"],
          },
        },
      },
    },
  };
});
