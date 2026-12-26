/// <reference path="../../scripts/build-office-script.d.mts" />
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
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
  // Every newly selected deck gets a fresh sandbox. Reuse only the app script, never document data.
  const scripts = new Map<PptAsset, Promise<string>>();
  function slides(kind: PptAsset) {
    if (!dev) return pptAsset(pptRoot, kind);
    const cached = scripts.get(kind);
    if (cached) return cached;
    const source = pptAsset(pptRoot, kind);
    scripts.set(kind, source);
    void source.catch(() => { if (scripts.get(kind) === source) scripts.delete(kind); });
    return source;
  }
  return {
    name: 'office-preview-assets',
    resolveId(id) { if (id === preview || id === editor) return '\0' + id; },
    configResolved(config) { dev = config.command === 'serve'; base = config.base; },
    configureServer(server) {
      const inputs = ['src/', 'editor.txt', 'preview.txt', '../../shared/file-preview/office/',
        '../../shared/appearance/textCaret.css', '../../shared/chat/threadScrollbar.less']
        .map(path => fileURLToPath(new URL(path, pptRoot)));
      server.watcher.add(inputs.filter(path => existsSync(path)));
      server.watcher.on('all', (_, file) => {
        const changed = normalize(file);
        if (inputs.some(path => path.endsWith(sep) ? changed.startsWith(path) : changed === path)) scripts.clear();
      });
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
        : slides(format === 'pptx' ? 'preview' : 'editor');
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
