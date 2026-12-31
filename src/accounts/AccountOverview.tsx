import type { ReactNode } from 'react';
import { Button, SpinLoading } from 'antd-mobile';
import { Clock3, Eye, EyeOff, Laptop, RefreshCw, Users, Zap } from 'lucide-react';
import { AddOfficialAccountButton } from '../../../../shared/accounts/AddOfficialAccountButton';
import { FingerprintButton } from '../../../../shared/accounts/fingerprint';
import { compactUsageUpdated } from '../../../../shared/accounts/format';
import type { OfficialAccountSource } from '../../../../shared/accounts/source';
import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { displayDate } from './formatters';

interface AccountOverviewProps {
  count: number;
  canConsume: boolean;
  online: number;
  privateMode: boolean;
  refreshing: boolean;
  updatedAt: number | null;
  desktopLayout: boolean;
  deviceSelector: ReactNode;
  chatGptMenu: ReactNode;
  consuming: boolean;
  busy: boolean;
  onPrivacy: () => void;
  onRefresh: () => void;
  onConsume: () => void;
  onAdd: (source: OfficialAccountSource) => void;
}

function UsageActions(props: AccountOverviewProps) {
  const { count, canConsume, busy, consuming, refreshing, onConsume, onRefresh } = props;
  const loading = props.desktopLayout ? {} : { loadingIcon: <SpinLoading color="currentColor" /> };
  return <div className="accounts-overview-actions">
    <Button className="accounts-consume" loading={consuming} disabled={!canConsume || busy} onClick={onConsume}
      aria-label={t('client.mobile.consumeQuota')} aria-busy={consuming} {...loading}>
      <Zap size={23} /><span>{t('client.mobile.consumeQuota')}</span>
    </Button>
    <Button color="primary" loading={refreshing} disabled={!count || busy} onClick={onRefresh}
      aria-label={t('client.accounts.refreshAllUsage')} aria-busy={refreshing} {...loading}>
      <RefreshCw size={18} /><span>{t('client.accounts.refreshAllUsage')}</span>
    </Button>
  </div>;
}

function CompactStats({ count, online, updatedAt }: AccountOverviewProps) {
  const language = useLanguage();
  return <div className="accounts-summary">
    <div className="accounts-totals">
      <span><Users size={20} />{t('client.accounts.summaryCount', { count })}</span>
      <span><Laptop size={20} />{t('client.accounts.summaryOnline', { count: online })}</span>
    </div>
    <span className="accounts-updated">{compactUsageUpdated(updatedAt, language)}</span>
  </div>;
}

export function AccountOverview(props: AccountOverviewProps) {
  useLanguage();
  const { count, online, privateMode, updatedAt, onPrivacy, onAdd, deviceSelector, chatGptMenu } = props;
  const title = <>
    <h1>{t('client.accounts.accounts')}</h1>
    <button className="icon-button" type="button" onClick={onPrivacy} aria-pressed={privateMode}
      aria-label={privateMode ? t('client.accounts.showAccountEmails') : t('client.accounts.hideAccountEmails')}>
      {privateMode ? <EyeOff size={20} /> : <Eye size={20} />}
    </button>
  </>;
  const add = <AddOfficialAccountButton className="official-account-add"
    label={t('client.accounts.addAccount')} onSelect={onAdd} />;

  if (!props.desktopLayout) return <section className="accounts-overview accounts-compact">
    <header><div className="accounts-title">{title}</div>{add}</header>
    <CompactStats {...props} />
    <div className="accounts-controls">{deviceSelector}<UsageActions {...props} /></div>
  </section>;

  return <>
    <section className="accounts-overview">
      <header>{title}</header>
      <div className="accounts-overview-stats">
        <div className="accounts-stat"><Users size={26} />
          <span><b>{count}</b><small>{t('client.accounts.accounts.5088a9')}</small></span></div>
        <div className="accounts-stat"><Laptop size={26} />
          <span><b>{online}</b><small>{t('client.accounts.onlineDevices')}</small></span></div>
        <UsageActions {...props} />
      </div>
    </section>
    <div className="accounts-toolbar">
      <span className="accounts-updated"><Clock3 size={16} />{t('client.accounts.usageUpdated')}
        {updatedAt ? displayDate(new Date(updatedAt).toISOString()) : t('client.accounts.notRefreshed')}</span>
      <div className="accounts-toolbar-controls">
        {deviceSelector}{add}<FingerprintButton />{chatGptMenu}
      </div>
    </div>
  </>;
}
