import { uiText } from "../localization/uiText";
import { Check, Server } from 'lucide-react';
import { accountSource } from '../accounts/source';
import antigravityLogo from '../accounts/assets/antigravity.svg';
import claudeCodeLogo from '../accounts/assets/claude-code.svg';
import { ProviderWebsiteIcon } from '../provider-market/ProviderWebsiteIcon';
import { isAntigravityChoice } from '../remote-chat/guiAccounts';
import { ProxyAccountDetails, type ProxyAccountDetailsProps } from './ProxyAccountDetails';
import styles from './ProxyAccountPicker.module.less';

export interface GuiAccountChoice {
  kind: 'account' | 'provider' | 'aggregate';
  id: string; name: string; detail: string; selected: boolean; disabled?: boolean;
  accountDetails?: ProxyAccountDetailsProps; searchDetail?: string;
  accountSource?: string;
  websiteUrl?: string;
}

function AccountAvatar({ choice }: { choice: GuiAccountChoice }) {
  if (choice.kind !== 'account' && !isAntigravityChoice(choice)) {
    return <span className={`${styles.avatar} ${styles.providerAvatar}`} role="img"
      aria-label={uiText("client.app.thirdPartyProvider")}>
      {choice.kind === 'provider' ? <ProviderWebsiteIcon url={choice.websiteUrl} size={18} />
        : <Server size={16} aria-hidden="true" />}
    </span>;
  }

  const source = choice.kind === 'account' ? accountSource(choice) : 'antigravity';
  return <span className={styles.avatar} role="img" aria-label={uiText("client.mobile.officialAccounts")}>
    {officialIcon(source, choice.name)}
  </span>;
}

function officialIcon(source: string, name: string) {
  switch (source) {
    case 'codex': return <span className={styles.chatGptLogo} />;
    case 'claudeCode': return <img src={claudeCodeLogo} alt="" width={20} height={20} draggable={false} />;
    case 'antigravity': return <img src={antigravityLogo} alt="" width={22} height={22} draggable={false} />;
    default: return Array.from(name.trim())[0]?.toUpperCase() || '?';
  }
}

export function GuiAccountGroup({ choices, onSelect, disabled, concurrent }: {
  choices: GuiAccountChoice[]; onSelect: (choice: GuiAccountChoice) => void; disabled: boolean;
  concurrent?: boolean;
}) {
  return <section className={styles.group} aria-label={uiText("client.workspaceSettings.accounts")}>
    {choices.length ? choices.map((choice) => <button key={`${choice.kind}:${choice.id}`} type="button"
      className={`${styles.option} ${choice.selected ? styles.selected : ''}`}
      aria-pressed={choice.selected} disabled={disabled || choice.disabled}
      onClick={() => { if (!choice.selected) onSelect(choice); }}>
      <AccountAvatar choice={choice} />
      <span className={styles.accountBody}>
        <span className={styles.optionName} title={choice.name}>{choice.name}</span>
        {choice.kind === 'account' && choice.accountDetails ? <ProxyAccountDetails {...choice.accountDetails} />
          : choice.detail && <small>{choice.detail}</small>}
        {choice.disabled && <small>{uiText("client.chat.thisAccountIsUnavailable")}</small>}
      </span>
      <span className={styles.selectionMark} aria-hidden={concurrent || !choice.selected}>
        {choice.selected && <Check size={14} aria-label={uiText("client.workspaceSettings.currentlyUsing")} />}
      </span>
    </button>) : <p className={styles.hint}>{uiText("client.workspaceSettings.noMatches")}</p>}
  </section>;
}
