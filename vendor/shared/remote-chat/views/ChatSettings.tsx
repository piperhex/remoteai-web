import { useContextSettingsSheet } from '../client/useContextSettingsSheet';
import { displayError } from '../../localization/browserClient';
import { t, useLanguage } from '../../localization/browserClient';
import { useEffect, useState } from 'react';
import { ImageAccountSettings } from '../../conversation/ImageAccountSettings';
import { textOnlyChat } from '../../conversation/imageGeneration';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { useCliGui } from '../../cli-gui/context';
import { cliSettingsFields, cliSettingsPatch } from '../../cli-gui/settingsFields';
import { ChatUsage } from './ChatUsage';
import { ChatContextSettings } from './ChatContextSettings';
import { ChatProfileMenu, type ChatConnectionProps } from './ChatProfileMenu';
import { ChatSettingsFields, ChatSettingsModelSheet } from './ChatSettingsFields';
import { ChatSettingsSheet } from './ChatSettingsSheet';
import type { ContextSettingsApi } from '../contextSettings';
import type { ReadUsage } from '../usage';
import type { ReadConversationMetrics } from '../conversationMetrics';
import type { Model, ThreadTokenUsage } from './types';
import { MODEL_CATALOG_TIMEOUT, type ComposerSettings } from '../composer';
import { composerSettingsFields, settingsNotice,
  type SettingField } from '../settingsMenu';

interface Props {
  connection: ChatConnectionProps;
  hideProfile?: boolean;
  cliLocked?: boolean;
  cwd?: string;
  threadId: string | null;
  metricsId?: string | null;
  contextSettings: ContextSettingsApi;
  tokenUsage?: ThreadTokenUsage;
  readUsage: ReadUsage;
  readConversationMetrics: ReadConversationMetrics;
  models: Model[];
  selection: ComposerSettings;
  saving: boolean;
  ready: boolean;
  error: string;
  updateSettings: (settings: Partial<ComposerSettings>) => Promise<void>;
  refreshModels: () => Promise<void>;
  onClose: () => void;
}

export function ChatSettings({ models, selection, saving, ready, error, updateSettings, refreshModels, onClose,
  readUsage, readConversationMetrics, tokenUsage, threadId, metricsId = threadId, contextSettings, connection,
  cliLocked = false, hideProfile, cwd }: Props) {
  useLanguage();
  const cli = useCliGui();
  const external = !!cli && cli.state.engine !== 'codex';
  const desktop = useDesktopLayout();
  const [field, setField] = useState<SettingField | null>(null);
  const context = useContextSettingsSheet(threadId, ready && !external);
  const [imagesOpen, setImagesOpen] = useState(false);
  useEffect(() => { if (!ready || external || !connection.images) setImagesOpen(false); },
    [ready, external, connection.images]);
  const nestedOpen = field !== null || context.open || imagesOpen;
  const warning = error === MODEL_CATALOG_TIMEOUT ? error : undefined;
  const notice = settingsNotice({ saving, ready, error });
  const fields = external ? cliSettingsFields(cli.state, ready, selection) : composerSettingsFields(models, selection);
  const selectInline = (field: SettingField, value: string) => {
    if (external && field !== 'speed') return cli.controller.patch(cliSettingsPatch(cli.state, field, value));
    if (value !== selection[field] || error) void updateSettings({ [field]: value });
  };
  const choose = async (value: string) => {
    if (!field) return;
    if (external) cli.controller.patch(cliSettingsPatch(cli.state, field, value));
    else if (value !== selection[field] || error) await updateSettings({ [field]: value });
    setField((current) => current === field ? null : current);
  };
  const usage = <ChatUsage read={readUsage} active={!nestedOpen} ready={ready} tokenUsage={tokenUsage}
    card={!desktop} readConversationMetrics={readConversationMetrics} threadId={metricsId}
    onContextSettings={threadId && !external ? context.show : undefined} />;
  return <ChatSettingsSheet hideHeader onClose={onClose}>
    <div className={`chat-settings${desktop ? '' : ' chat-settings-mobile'}`} aria-hidden={nestedOpen}>
      {!desktop && usage}
      {context.saved && <p role="status" className="chat-muted" style={{ maxWidth: 400 }}>
        {t('client.chatSettings.context.saved')}
      </p>}
      {!hideProfile && <ChatProfileMenu {...connection} variant="settings" compact={!desktop} ready={ready}
        cliLocked={cliLocked} cliCwd={cwd} />}
      {!external && connection.images && <button type="button" className="chat-setting-entry"
        disabled={!ready} tabIndex={nestedOpen ? -1 : 0} onClick={() => setImagesOpen(true)}>
        <strong>{t('client.imageGeneration.title')}</strong><span /><span aria-hidden="true">›</span>
      </button>}
      <ChatSettingsFields fields={fields} compact={!desktop} inactive={nestedOpen}
        openModel={() => setField('model')} change={selectInline} />
      {external && <button type="button" className="chat-button" disabled={fields[0].disabled}
        onClick={() => { onClose(); void cli.controller.install(); }}>{t('client.cliGui.update')}</button>}
      {(!external || error || selection.speed) && !!notice && <p role={error ? 'alert' : 'status'}
        className={error ? 'chat-error' : 'chat-muted'}>{displayError(notice)}</p>}
      {!!error && !warning && <button type="button" className="chat-button"
        onClick={() => { void updateSettings(selection); }}>
        {t("client.chat.saveAgain")}</button>}
      {desktop && usage}
    </div>
    {field && <ChatSettingsModelSheet field={fields[0]} ready={ready} refresh={refreshModels} warning={warning}
      choose={value => { void choose(value); }} close={() => setField(null)} />}
    {imagesOpen && connection.images && <AdaptiveSheet open title={t('client.imageGeneration.title')} width={400}
      className="chat-image-accounts-sheet" onBack={() => setImagesOpen(false)} onClose={() => setImagesOpen(false)}>
      <ImageAccountSettings api={connection.images} compact textOnly={textOnlyChat(models, selection.model)} />
    </AdaptiveSheet>}
    {context.open && threadId && <ChatContextSettings key={threadId} threadId={threadId} api={contextSettings}
      onClose={context.close} onNextTurn={context.confirm} />}
  </ChatSettingsSheet>;
}
