import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { WebLocaleProvider } from '../src/i18n/WebLocaleProvider';
import { ApplicationTypography } from '../../../shared/appearance/ApplicationTypography';
import { GuiChatSettingsButton } from '../../../shared/conversation/GuiChatSettingsButton';
import { ChatTurnSummary } from '../../../shared/remote-chat/views/ChatTurnSummary';
import { imageSettingsFixture } from '../../../shared/remote-chat/testing/imageSettingsFixture';
import { p2pFixture } from '../../../shared/remote-chat/testing/p2pFixture';
import { createGuiSettingsClient } from '../../../shared/remote-chat/guiSettings';
import { ChatSettings } from '../../../shared/remote-chat/views/ChatSettings';
import { ChatListButton } from '../../../shared/remote-chat/views/ChatListButton';
import { ChatUsageContext } from '../../../shared/remote-chat/ChatUsageContext';
import { useVisibleChatUsage } from '../../../shared/remote-chat/views/useVisibleChatUsage';
import { accountThreads, concurrentAccounts, managedAccountFixture,
  readAccountUsage } from '../../../shared/remote-chat/testing/concurrentAccounts';
import { initialSettings, settingsCardFixture } from '../../../shared/remote-chat/testing/settingsFixture';
import { setInterfaceLanguage } from '../../../shared/localization/interfaceLanguage';
import { t } from '../../../shared/localization/browserClient';
import { initializeTheme } from '../src/theme/preference';
import '../src/styles.css';
import '../../../shared/remote-chat/views/chat.css';

const params = new URLSearchParams(location.search);
initializeTheme();
setInterfaceLanguage(params.get('language') ?? 'zh');
const imageCount = Number(params.get('images'));
const images = imageSettingsFixture(imageCount, !imageCount);
const pc = p2pFixture(true, Number(params.get('p2p') ?? 3), params.has('retry'));
const client = { ...createGuiSettingsClient(<T,>(body: object) => pc.request<T>(body)), images };
const fixture = {
  ...settingsCardFixture,
  models: params.has('textOnly') ? settingsCardFixture.models.map(model =>
    ({ ...model, inputModalities: ['text'] })) : settingsCardFixture.models,
  readUsage: async () => ({ ...await settingsCardFixture.readUsage(),
    primaryRemainingPercent: Number(params.get('remaining') ?? 0) }),
  tokenUsage: { ...settingsCardFixture.tokenUsage,
    contextTokens: params.has('context') ? Number(params.get('context')) : undefined },
};

function Harness() {
  const [selection, setSelection] = useState(initialSettings);
  const [open, setOpen] = useState(!params.has('desktop') && !params.has('failure'));
  const [threadId, setThreadId] = useState(params.get('thread') ?? '');
  const managed = useMemo(() => threadId === 'antigravity' ? managedAccountFixture(model =>
    setSelection(model ? { ...initialSettings, model: model.model, effort: model.defaultReasoningEffort }
      : initialSettings)) : null, [threadId]);
  const settings = threadId ? { ...fixture, threadId, readUsage: managed?.readUsage ?? readAccountUsage,
    models: managed?.models ?? fixture.models,
    connection: { ...fixture.connection, client: managed?.client ?? concurrentAccounts } } : fixture;
  const usage = useVisibleChatUsage(settings.readUsage, true, settings.threadId);
  return <ChatUsageContext.Provider value={usage}>
    <main style={{ minHeight: '100dvh', padding: 20, background: '#f4f4f4' }}>
    <button onClick={() => setOpen(true)}>{t('client.chat.chatSettings.1e06eb')}</button>
    {threadId && <>
      <ChatListButton client={settings.connection.client} active ready expanded={false} onClick={() => setOpen(true)} />
      {accountThreads.map(id => <button key={id} onClick={() => { setThreadId(id); setOpen(true); }}>{id}</button>)}
    </>}
    {params.has('desktop') && <GuiChatSettingsButton active settings={client} textOnly={params.has('textOnly')} />}
    {params.has('failure') && <ChatTurnSummary onOpen={() => {}} turn={{ id: 'done', status: 'completed',
      items: [{ id: 'sample', type: 'imageGeneration', status: 'failed', imageFailure: 'limit' }] }} />}
    {open && <ChatSettings {...settings} selection={selection}
      connection={params.has('images') ? { ...settings.connection, images } : settings.connection}
      updateSettings={async patch => setSelection(current => ({ ...current, ...patch }))}
      onClose={() => setOpen(false)} />}
  </main></ChatUsageContext.Provider>;
}

createRoot(document.getElementById('root')!).render(params.has('images') || params.has('p2p')
  ? <WebLocaleProvider><ApplicationTypography><Harness /></ApplicationTypography></WebLocaleProvider>
  : <Harness />);
