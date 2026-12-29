import { displayError } from '../../localization/browserClient';
import { t, useLanguage } from '../../localization/browserClient';
import { useEffect, useState } from 'react';
import { Check, Download, Monitor, User } from 'lucide-react';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import type { GuiAccountChoice, GuiAccountsClient } from '../guiAccounts';
import { useCliGui } from '../../cli-gui/context';
import { useChatAccount } from '../client/useChatAccount';
import { useGuiAccounts } from '../client/useGuiAccounts';
import type { GuiToolsClient } from '../guiTools';
import { ChatGuiUpdateSheet } from './ChatGuiUpdateSheet';
import { ChatSettingsConnection } from './ChatSettingsConnection';
import { MobileEngineSelector } from '../../cli-gui/MobileEngineSelector';

export interface ChatConnectionProps {
  client: GuiAccountsClient; deviceName: string; chooseDevice: () => void;
  images?: GuiToolsClient['settings']['images'];
}
type Props = ChatConnectionProps & { ready: boolean; active?: boolean } & (
  { variant: 'settings'; compact?: boolean; cliLocked?: boolean; cliCwd?: string } | { variant?: 'profile'; email: string;
    guiTools: GuiToolsClient; running: boolean }
);

export function ChatProfileMenu(props: Props) {
  const { client, deviceName, ready, chooseDevice, active = true } = props;
  const settings = props.variant === 'settings';
  const cli = useCliGui();
  useLanguage();
  const [panel, setPanel] = useState<'profile' | 'accounts' | 'update' | null>(null);
  const [query, setQuery] = useState('');
  useEffect(() => { if (!active) setPanel(null); }, [active]);
  const accounts = useGuiAccounts(client, active && ready);
  const { current, initials, choices: pool, concurrent, pending, refreshUsage } =
    useChatAccount(accounts.snapshot, t('client.chat.me'), cli?.state.engine);
  const disabled = pending || !!concurrent || accounts.loading || Boolean(accounts.saving) || !ready || !accounts.snapshot?.running;
  const choices = pool.filter(choice =>
    `${choice.name} ${choice.detail} ${choice.searchDetail ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const openAccounts = () => {
    setQuery(''); setPanel('accounts');
    if (ready) { accounts.refresh(); refreshUsage?.(); }
  };
  const name = <span className="chat-account-identity">
    <span>{current?.name || (pending || concurrent ? '—' : t('client.chat.chooseAccount'))}</span>
    {(current?.plan || concurrent) && <span className="chat-account-badges">
      {current?.plan && <span className="chat-account-badge">{current.plan}</span>}
      {concurrent && <span className="chat-account-badge chat-account-auto" translate="no"
        title={t('client.workspaceSettings.concurrentAssignment')}>auto</span>}
    </span>}
  </span>;
  const select = async (choice: GuiAccountChoice) => {
    if (!disabled && choice.available && choice !== current
      && await accounts.select({ kind: choice.kind, id: choice.id,
        ...(cli ? { engine: cli.state.engine } : {}) })) {
      refreshUsage?.(); setPanel(settings ? null : 'profile');
    }
  };
  const close = () => { if (!accounts.saving) setPanel(null); };
  const connectionOptions = <>
    <button type="button" className="chat-profile-option" aria-label={t("client.chat.switchComputer")}
      onClick={() => { close(); chooseDevice(); }}><Monitor size={22} /><span className="chat-grow">
        <strong>{t("client.chat.switchComputer")}</strong><small>{deviceName}</small></span><span>›</span></button>
    <button type="button" className="chat-profile-option" aria-label={t("client.chat.switchAccount")}
      onClick={openAccounts}>
      <User size={22} /><span className="chat-grow"><strong>{t("client.chat.switchAccount")}</strong>
        <small>{name}</small></span><span>›</span></button>
  </>;
  return <>
    {settings ? (props.compact ? <ChatSettingsConnection deviceName={deviceName}
      accountName={name}
      onDevice={() => { close(); chooseDevice(); }}
      onAccount={openAccounts}>
      <MobileEngineSelector ready={ready} active={active} locked={props.cliLocked} cwd={props.cliCwd} />
    </ChatSettingsConnection>
      : connectionOptions) : <button type="button"
      className="chat-profile-trigger"
      aria-label={t("client.chat.openProfileMenu")} aria-expanded={panel !== null} onClick={() => setPanel('profile')}>
      {initials}</button>}
    {panel === 'update' && active && props.variant !== 'settings' && <ChatGuiUpdateSheet client={props.guiTools}
      active={active} connected={ready} running={props.running} deviceName={deviceName}
      onClose={close} onBack={() => setPanel('profile')} />}
    {panel && panel !== 'update' && <AdaptiveSheet open hideMobileHeader={panel === 'accounts'}
      className={panel === 'accounts' ? 'chat-picker-sheet' : undefined}
      title={panel === 'accounts' ? t("client.chat.switchAccount") : t("client.chat.accountAndComputer")} width={400}
      subtitle={panel === 'accounts' ? t("client.chat.useTheSameChatAccountAsYourComputer") : undefined} onClose={close}
      onBack={panel === 'accounts' && !accounts.saving ? () => setPanel(settings ? null : 'profile') : undefined}>
      {panel === 'profile' && props.variant !== 'settings' ? <div className="chat-detail-stack">
        <p className="chat-muted">{props.email}</p>
        {connectionOptions}
        <button type="button" className="chat-profile-option" aria-label={t("client.app.updateCodexGui")}
          onClick={() => setPanel('update')}><Download size={22} /><span className="chat-grow">
            <strong>{t("client.app.updateCodexGui")}</strong><small>{t("client.app.checkAndUpdateCodexGuiOnThisComputer")}</small>
          </span><span>›</span></button>
      </div> : <div className="chat-detail-stack">
        <input className="chat-answer" aria-label={t("client.chat.searchAccounts")} placeholder={t("client.chat.searchNamesOrNotes")} value={query}
          onChange={event => setQuery(event.target.value)} />
        {!ready && <p className="chat-muted">{t("client.chat.connectToYourComputerToSwitchAccounts")}</p>}
        {(accounts.loading || pending) && <p role="status">{t("client.chat.syncingAccounts")}</p>}
        {ready && accounts.snapshot && !accounts.snapshot.running && <p className="chat-muted">
          {t("client.chat.chatIsUnavailableOnYourComputerReopenRemoteAiOn")}</p>}
        {accounts.error && <><p role="alert" className="chat-error">{displayError(accounts.error)}</p>
          <button type="button" className="chat-button" disabled={!ready || accounts.loading || Boolean(accounts.saving)}
            onClick={accounts.refresh}>{t("client.chat.reloadAccounts")}</button></>}
        <div className="chat-account-choices chat-scroll">{choices.map(choice => <button type="button"
          key={`${choice.kind}:${choice.id}`} className="chat-profile-option" aria-label={choice.name}
          aria-pressed={!!concurrent || choice === current}
          disabled={disabled || choice === current || !choice.available}
          onClick={() => { void select(choice); }}><span className="chat-grow"><strong>{choice.name}</strong>
            <small>{choice.detail}</small>{!choice.available && <small>{t("client.chat.thisAccountIsUnavailable")}</small>}</span>
          {accounts.saving === `${choice.kind}:${choice.id}` ? t("client.chat.switching")
            : concurrent ? <Check size={20} aria-hidden="true" /> : choice === current && t("client.accounts.current")}</button>)}
          {!choices.length && accounts.snapshot?.running && !accounts.loading && !pending && <p className="chat-muted">
            {pool.length ? t("client.chat.noMatchingAccounts") : t("client.chat.noAccountsAvailableAddAnAccountOnYourComputerFirst")}</p>}
        </div>
      </div>}
    </AdaptiveSheet>}
  </>;
}
