import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ApplicationTypography } from '../../../shared/appearance/ApplicationTypography';
import { BrowserNavigationProvider } from '../../../shared/browser/BrowserNavigationProvider';
import { BrowserPage } from '../../../shared/browser/BrowserPage';
import { useDesktopLayout } from '../../../shared/layout/useDesktopLayout';
import { WebLocaleProvider } from '../src/i18n/WebLocaleProvider';
import { initializeTheme } from '../src/theme/preference';
import { ChatFilePreviewContent } from '../../../shared/remote-chat/views/ChatFilePreview';
import { ChatFileContext } from '../../../shared/remote-chat/views/ChatFileLink';
import { ChatDetailsWorkspace } from '../../../shared/remote-chat/views/ChatDetailsWorkspace';
import { ChatMarkdown } from '../../../shared/remote-chat/views/ChatMarkdown';
import { setLanguage, useLanguage } from '../../../shared/localization/browserClient';
import type { FileClient } from '../../../shared/remote-chat/fileDownload';
import 'antd/dist/reset.css';
import 'antd-mobile/es/global';
import '../src/styles.css';
import '../../../shared/remote-chat/views/chat.css';
import '../../../shared/remote-chat/views/messages.css';
import '../../../shared/remote-chat/views/desktopMessages.css';

initializeTheme();
interface Fixture {
  path: string; text: string; assets: Record<string, { data: string; mime: string }>; stalledPath?: string;
}
const fixture = (window as unknown as { htmlFixture: Fixture }).htmlFixture;
const sessions = new Map<string, string>();
const reads: string[] = [];
Object.assign(window, { assetReads: reads, assetSessions: sessions, setPreviewLanguage: setLanguage });
const client: FileClient = {
  open: async (threadId, path) => {
    if (threadId !== 'selected-remote-computer') throw new Error('Wrong computer');
    reads.push(path);
    if (path === fixture.stalledPath) await new Promise(() => {});
    const asset = fixture.assets[path];
    if (!asset) throw new Error('Missing asset');
    const id = crypto.randomUUID(); sessions.set(id, path);
    return { id, name: path.split('/').at(-1)!, size: atob(asset.data).length, mimeType: asset.mime };
  },
  read: async ({ id, offset, length }) => ({ offset,
    data: btoa(atob(fixture.assets[sessions.get(id)!].data).slice(offset, offset + length)) }),
  close: async (_threadId, id) => { sessions.delete(id); },
};
const context = { client, threadId: 'selected-remote-computer', ready: true,
  load: async () => ({ path: fixture.path, text: fixture.text }) };

function PreviewFixture() {
  const desktop = useDesktopLayout();
  const language = useLanguage();
  const [browser, setBrowser] = useState(false);
  if (!new URLSearchParams(location.search).has('drawer')) {
    return <ChatFilePreviewContent path={fixture.path} context={context} mobile={!desktop} />;
  }
  const chat = <div className="chat-page" hidden={browser} style={{ height: '100dvh' }}>
    <ChatFileContext.Provider value={context}>
      <ChatDetailsWorkspace selected={context.threadId} active={!browser} enabled={desktop}>
        <ChatMarkdown text={`[Open report](${fixture.path.replaceAll(' ', '%20')})`} />
      </ChatDetailsWorkspace>
    </ChatFileContext.Provider>
  </div>;
  if (desktop) return chat;
  return <BrowserNavigationProvider onOpen={() => setBrowser(true)}>
    <div style={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}>
      {chat}
      <BrowserPage language={language} active={browser} onClose={() => setBrowser(false)} />
    </div>
  </BrowserNavigationProvider>;
}

createRoot(document.getElementById('root')!).render(
  <ApplicationTypography><WebLocaleProvider><PreviewFixture /></WebLocaleProvider></ApplicationTypography>,
);
