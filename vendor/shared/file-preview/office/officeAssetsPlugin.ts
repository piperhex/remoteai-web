/// <reference path="../../scripts/build-office-script.d.mts" />
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { buildOfficeScript } from '../../scripts/build-office-script.mjs';

type PptAsset = 'preview' | 'editor';

async function pptAsset(root: URL, kind: PptAsset): Promise<string> {
  const snapshot = new URL(kind + '.txt', root);
  if (existsSync(snapshot)) return readFile(snapshot, 'utf8');
  const entry = new URL('scripts/build.mjs', root);
  const local: { buildScript(asset: PptAsset): Promise<string> } = await import(entry.href);
  return local.buildScript(kind);
}

const preview = 'virtual:ppt/preview?office-script';
const editor = 'virtual:ppt/editor?office-script';

/** A classic script can execute inside an opaque iframe without granting it an application origin. */
export function officeAssetsPlugin(pptRoot: URL): Plugin {
  let dev = false;
  let base = '/';
  const entriesByUrl = new Map<string, () => Promise<string>>();
  return {
    name: 'office-preview-assets',
    resolveId(id) { if (id === preview || id === editor) return '\0' + id; },
    configResolved(config) { dev = config.command === 'serve'; base = config.base; },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const key = request.url?.split('?')[0];
        const entry = key && entriesByUrl.get(key);
        if (!entry) return next();
        try {
          response.setHeader('Content-Type', 'text/javascript');
          response.end(await entry());
        } catch (error) { next(error); }
      });
    },
    async load(id) {
      if (!id.endsWith('?office-script')) return;
      const format = id === '\0' + preview ? 'pptx' : id === '\0' + editor ? 'presentation' : 'docx';
      const entry = () => format === 'docx'
        ? buildOfficeScript(id.split('?')[0])
        : pptAsset(pptRoot, format === 'pptx' ? 'preview' : 'editor');
      if (format === 'docx' && !id.endsWith('/docxFrame.ts?office-script')) throw new Error('Unknown Office renderer');
      if (dev) {
        const url = `${base}office-preview/${format}.js`;
        entriesByUrl.set(url, entry);
        return `export default ${JSON.stringify(url)}`;
      }
      const asset = this.emitFile({ type: 'asset', name: `office-${format}.js`, source: await entry() });
      return `export default import.meta.ROLLUP_FILE_URL_${asset}`;
    },
  };
}
