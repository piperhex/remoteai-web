import { useContext, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfigProvider, theme } from 'antd';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { browserEvent } from '../../browser/automation';
import type { ReplyQuote } from '../../conversation/replyQuotes';
import { BrowserPage } from '../../browser/BrowserPage';
import { BrowserNavigationContext, BrowserNavigationProvider } from '../../browser/BrowserNavigationProvider';
import { BrowserClientContext } from '../../file-preview/workspace/browserClient';
import { useComposerImageAnnotations } from '../../chat/ImageAnnotations';
import type { BrowserClient, BrowserCommand, BrowserEvent, BrowserReply, ManagedBrowserTab } from '../../browser/automation';
import { ApplicationTypography } from '../../appearance/ApplicationTypography';
import { saveGlobalFontSize } from '../../appearance/fontSize';
import { setGuiLanguage } from '../../localization/uiText';
import '../../file-preview/workspace/websitePreview.css';
import 'antd/dist/reset.css';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') ?? 'local';
const kind = params.get('kind') ?? 'conversation';
const dark = params.has('dark');
const manual = kind === 'manual';
const address = manual ? new URL('manual-form', location.href).href : `http://127.0.0.1:18336/${mode}/${kind}`;
const threadId = `page-menu-${mode}`;
setGuiLanguage('zh');
saveGlobalFontSize(dark ? 20 : 14);
document.documentElement.dataset.theme = dark ? 'dark' : 'light';

function preview() {
  const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 700;
  const paint = canvas.getContext('2d')!;
  paint.fillStyle = '#eff5f2'; paint.fillRect(0, 0, 1200, 700);
  paint.fillStyle = '#215e4b'; paint.fillRect(60, 70, 1080, 100);
  paint.fillStyle = '#ffffff'; paint.font = '32px sans-serif'; paint.fillText('项目交付 · 网页预览', 95, 132);
  paint.fillStyle = '#22362d'; paint.font = '24px sans-serif';
  paint.fillText('在此右键或长按，将标注后的页面加入当前草稿。', 95, 240);
  return canvas.toDataURL('image/png').split(',')[1];
}
const image = preview();
const fixtureTab: ManagedBrowserTab = { id: '9d22f649-6f4d-42e3-85e8-58ff33045390',
  threadId, url: address, title: '项目交付' };
const listeners = new Set<(event: BrowserEvent) => void>();
let pending: { operation: string; command: BrowserCommand; resolve: (value: unknown) => void } | undefined;
function tool(tabId: string, command: BrowserCommand) {
  return new Promise<unknown>(resolve => {
    const operation = crypto.randomUUID();
    pending = { command, operation, resolve };
    listeners.forEach(listener => listener({ type: 'referenceAction', tabId, operation }));
  });
}

const client: BrowserClient = {
  native: isTauri(), subscribe: async callback => isTauri()
    ? listen<{ method: string; params: object }>('codex-gui-event', event => {
      const parsed = browserEvent(event.payload); if (parsed) callback(parsed);
    }) : (() => { listeners.add(callback); return () => listeners.delete(callback); })(),
  request: async request => {
    if (isTauri()) return invoke<BrowserReply>('codex_gui_browser', { request });
    if (request.command.action === 'selectedText') return { result: { selectedText: params.get('selection') ?? '' } };
    if (request.command.action === 'reference') {
      const message = request.command.request;
      if (message.type === 'take' && pending?.operation === message.operation) return { command: pending.command };
      if (message.type === 'reply' && pending?.operation === message.operation) pending.resolve(message.result);
      return {};
    }
    return { tabs: [fixtureTab], tab: fixtureTab,
      result: { image: { mimeType: 'image/png', data: image }, loading: false, url: address, title: '项目交付' } };
  },
};

function Workspace() {
  const navigation = useContext(BrowserNavigationContext)!;
  const [enabled, setEnabled] = useState(true);
  const [scope, setScope] = useState('draft-a');
  const [images, setImages] = useState<Record<string, string[]>>({});
  const [toolText, setToolText] = useState('');
  const [quote, setQuote] = useState<ReplyQuote>();
  const [references, setReferences] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  useComposerImageAnnotations({ scope, enabled, browser: { client, threadId, add: value => {
    setQuote(value); return true;
  } }, mode: mode === 'local' ? 'direct' : 'relay',
    add: url => setImages(current => ({ ...current, [scope]: [...current[scope] ?? [], url] })),
    focus: () => input.current?.focus() });
  const open = async () => {
    if (manual || kind === 'provider') { navigation.openWebsite(address); return; }
    const result = await client.request({ threadId, command: { action: 'open', url: address,
      requestId: `page-menu-${mode}-${kind}`, destination: 'standalone' } });
    if (result.tab) navigation.openManaged(result.tab, client);
  };
  return <main style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
    <section style={{ padding: 12, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
      <button onClick={() => { void open(); }}>打开网页</button>
      <button onClick={() => setEnabled(value => !value)}>切换引用可用状态</button>
      <button onClick={() => setScope(value => value === 'draft-a' ? 'draft-b' : 'draft-a')}>切换草稿</button>
      <textarea ref={input} aria-label="消息" defaultValue="请查看标注的位置" />
      {quote && <span data-testid="page-quote" data-tab-id={quote.browserTabId}>{quote.text}</span>}
      {manual && quote?.browserTabId && <button onClick={async () => {
        const id = quote.browserTabId!;
        const snap = await tool(id, { action: 'snapshot' }) as { elements: { value?: string; reference: string }[] };
        const field = snap.elements.find(node => node.value === 'manual input');
        if (!field) return;
        await tool(id, { action: 'type', reference: field.reference, text: 'updated through quote' });
        setToolText(field.value ?? '');
      }}>验证页面操作</button>}
      <output data-testid="tool-text">{toolText}</output>
      <span data-testid="scope">{scope}</span><span data-testid="references">{references}</span>
      <div aria-label="图片附件">{(images[scope] ?? []).map((src, index) =>
        <img key={index} src={src} alt="标注" style={{ maxWidth: 100, maxHeight: 60 }} />)}</div>
    </section>
    <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      <BrowserPage language="zh" onReferenced={() => setReferences(value => value + 1)} />
    </div>
  </main>;
}
createRoot(document.getElementById('root')!).render(<ConfigProvider theme={{ algorithm:
  [dark ? theme.darkAlgorithm : theme.defaultAlgorithm, ...(mode === 'web' ? [] : [theme.compactAlgorithm])] }}>
  <ApplicationTypography><BrowserClientContext.Provider value={client}>
    <BrowserNavigationProvider onOpen={() => {}}><Workspace /></BrowserNavigationProvider>
  </BrowserClientContext.Provider></ApplicationTypography>
</ConfigProvider>);
