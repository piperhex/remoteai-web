import { useEffect, useRef } from 'react';

import { displayText } from '../localization/messages';
import type { MapController } from './controller';
import { handleEditor } from './bridge';
import { browserThumbnail } from './browserThumbnail';
import { editorLabels, fileLimit, type MapTopic } from './model';

export function MindMapPage({ controller, html, onBack }: { controller: MapController; html: string; onBack(): void }) {
  const frame = useRef<HTMLIFrameElement>(null), input = useRef<HTMLInputElement>(null);
  const target = useRef('');
  const back = useRef(onBack); back.current = onBack;
  useEffect(() => {
    let last: MapTopic | undefined;
    let editing = false;
    const render = () => {
      const root = document.documentElement;
      frame.current?.contentWindow?.postMessage({ type: 'render', labels: editorLabels(displayText),
        size: parseFloat(getComputedStyle(frame.current).fontSize) || 14,
        dark: root.dataset.theme === 'dark' || root.classList.contains('dark') || root.dataset.themeMode === 'dark',
        state: controller.state, cloud: !!controller.options.exchange,
        tree: editing || last === controller.tree ? null : controller.tree }, '*');
      last = controller.tree;
    };
    const receive = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      editing = event.data?.type === 'edit';
      void handleEditor(controller, event.data, { ready: () => { last = undefined; render(); },
        back: () => back.current(), attach: async id => { target.current = id; input.current?.click(); },
        thumbnail: (file, mime) => browserThumbnail(controller.options.assets, file, mime),
        preview: data => frame.current?.contentWindow?.postMessage(data, '*'),
        open: async file => {
          const bytes = await controller.options.assets.read(file.hash);
          if (!bytes) throw new Error('client.mindMap.invalid');
          const link = document.createElement('a');
          link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: file.mime }));
          link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        } });
      editing = false;
    };
    const unsubscribe = controller.subscribe(render);
    const theme = new MutationObserver(render); theme.observe(document.documentElement, { attributes: true });
    window.addEventListener('message',receive);
    const recover = () => void controller.open();
    window.addEventListener('online', recover); recover();
    return () => { unsubscribe(); theme.disconnect(); controller.close();
      window.removeEventListener('online',recover); window.removeEventListener('message',receive); };
  }, [controller]);
  return <section style={{ position: 'relative', flex: '1 1 auto', minHeight: 'min(65vh, 28rem)', height: '100%', width: '100%' }}>
    <input type="file" ref={input} hidden onChange={async event => {
      const file = event.target.files?.[0], id = target.current;
      event.target.value = '';
      if (!file) return;
      try {
        if (file.size > fileLimit) throw new Error('client.mindMap.limit');
        await controller.attach(id, { name: file.name, size: file.size, mime: file.type }, new Uint8Array(await file.arrayBuffer()));
      } catch (error) { controller.report(error); }
    }} />
    <iframe ref={frame} sandbox="allow-scripts" title={displayText('client.mindMap.title')} srcDoc={html}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0, fontSize: 'inherit' }} />
  </section>;
}
