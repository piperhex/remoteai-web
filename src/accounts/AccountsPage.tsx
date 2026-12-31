import type { AuthSession } from '../types';
import { ClaudeAccountCard } from './ClaudeAccountCard';
import { Alert } from 'antd';
import { ClaudeAccountDialogs } from '../../../../shared/accounts/ClaudeAccountDialogs';
import { AntigravityAccountDialogs } from '../../../../shared/accounts/AntigravityAccountActions';
import { AntigravityAccountCard } from './AntigravityAccounts';
import { AntigravityPhoneDialogs } from './AntigravityPhoneDialogs';
import { useDeviceAccounts } from './useDeviceAccounts';
import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { useCallback, useState } from 'react';
import { Empty, PullToRefresh, SpinLoading, Toast } from 'antd-mobile';
import { ChevronRight, Laptop } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../hooks';
import { refreshAll, switchDeviceAccount } from '../store';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { AddAccountSheet } from '../components/AddAccountSheet';
import { useRemoteModelRestartPrompt } from '../devices/useRemoteModelRestartPrompt';
import { AccountCard } from './AccountCard';
import { AccountOverview } from './AccountOverview';
import { ChatGptMenu } from '../../../../shared/accounts/ChatGptMenu';
import { FingerprintProvider } from '../../../../shared/accounts/fingerprint';
import { downloadOwner } from '../../../../shared/downloads/manager';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { AccountDetails } from './AccountDetails';
import { QuotaConsumptionSheet } from './QuotaConsumptionSheet';
import { selectUsageDevice, usageDevice } from './remoteUsage';
import { maskEmail } from './formatters';
import './styles.css';
import './mobile.css';

const REFRESH_TEXT = { get pulling() { return t("client.accounts.pullToRefresh"); }, get canRelease() { return t("client.accounts.releaseToRefresh"); }, get refreshing() { return t("client.accounts.refreshing"); }, get complete() { return t("client.accounts.refreshed"); } };

function AccountListStatus({ loading, desktop }: { loading: boolean; desktop: boolean }) {
  if (desktop) return loading ? <div className="page-loading">
    <SpinLoading /><span>{t('client.accounts.loadingAccounts')}</span>
  </div> : <Empty description={t('client.accounts.noAccountsYetSelectAddAccountToGetStarted')} />;
  return <div className="accounts-status" role="status">
    {loading ? <SpinLoading color="primary" /> : <strong>{t('client.mobile.noAccountsToDisplayYet')}</strong>}
    <span>{loading ? t('client.mobile.loadingAccountOverview')
      : t('client.mobile.tapAddAccountAndAuthorizeWithChatgptToViewThe')}</span>
  </div>;
}

export function AccountsPage({ session }: { session: AuthSession }) {
  useLanguage();
  const desktopLayout = useDesktopLayout();
  const dispatch = useAppDispatch();
  const { accounts, devices, loading, refreshing, switchingAccountId, lastRefreshAt } = useAppSelector(s => s.data);
  const { consumingQuota, refreshingAccountId, accountDeviceId } = useAppSelector(s => s.data);
  const usageBusy = refreshing || consumingQuota || Boolean(refreshingAccountId);
  const promptRestart = useRemoteModelRestartPrompt();
  const [privateMode, setPrivateMode] = useState(true);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [switchId, setSwitchId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { claude, antigravity, deviceSelector, openLogin, fingerprint } =
    useDeviceAccounts(session, devices, accountDeviceId);
  const accountCount = accounts.length + claude.accounts.length + antigravity.accounts.length;
  const deviceBusy = claude.busy || antigravity.busy;
  const reloadClaude = claude.reload;
  const reloadAntigravity = antigravity.reload;
  const [consumeDeviceName, setConsumeDeviceName] = useState<string | null>(null);
  const detail = accounts.find(account => account.id === detailId);
  const target = accounts.find(account => account.id === switchId);
  const online = devices.filter(device => device.online);
  const refresh = useCallback(async () => {
    reloadAntigravity(); reloadClaude();
    try { await dispatch(refreshAll()).unwrap(); }
    catch { /* The global toast reports the failure. */ }
  }, [dispatch, reloadAntigravity, reloadClaude]);
  const refreshAllSources = async () => {
    await Promise.all([claude.refreshAll(), antigravity.refreshAll(), dispatch(refreshAll())]);
  };
  const openConsumption = () => {
    try { setConsumeDeviceName(usageDevice(devices, accountDeviceId).name); }
    catch (error) { Toast.show({ icon: 'fail', content: error instanceof Error ? error.message : t("client.mobile.tryAgainLater") }); }
  };

  const switchAccount = async (deviceId: string) => {
    if (!target || switchingAccountId) return;
    try {
      const { result } = await dispatch(switchDeviceAccount({ deviceId, accountId: target.id })).unwrap();
      Toast.show({ icon: 'success', content: t("client.accounts.switchedToAnOfficialModel") });
      setSwitchId(null);
      if (result.requiresRestart) window.setTimeout(() => void promptRestart(deviceId), 0);
    } catch { /* The global toast reports the failure. */ }
  };

  return <FingerprintProvider host={desktopLayout && fingerprint
    ? { ...fingerprint, mask: privateMode ? maskEmail : undefined } : undefined}>
    <PullToRefresh onRefresh={refreshAllSources} renderText={status => REFRESH_TEXT[status]}>
      <div className="page-body accounts-page">
        <AccountOverview count={accountCount} canConsume={accounts.length > 0} desktopLayout={desktopLayout}
          online={online.length} privateMode={privateMode}
          refreshing={refreshing || deviceBusy} consuming={consumingQuota}
          busy={usageBusy || deviceBusy} onConsume={openConsumption} deviceSelector={deviceSelector}
          chatGptMenu={desktopLayout && <ChatGptMenu owner={downloadOwner(session)}
            notify={content => Toast.show({ position: 'top', content })} />}
          updatedAt={lastRefreshAt} onPrivacy={() => setPrivateMode(value => !value)}
          onRefresh={() => void refreshAllSources()} onAdd={source => {
            if (source === 'codex') setAdding(true);
            else openLogin(source);
          }} />
        {!online.length && !loading && <Alert type="info" message={t('client.officialAccounts.noDevice')} />}
        {claude.error && <Alert type="error" showIcon message={claude.error} />}
        {claude.notice && <Alert type="success" showIcon message={t(`client.officialAccounts.${claude.notice}`)}
          closable onClose={() => claude.setNotice(undefined)} />}
        {antigravity.error && <Alert type="error" showIcon message={antigravity.error} />}
        {loading || !accountCount ? <AccountListStatus desktop={desktopLayout}
          loading={loading || antigravity.loading || claude.loading} />
          : <div className="accounts-grid">
            {accounts.map(account => <AccountCard key={account.id}
              account={account} privateMode={privateMode} busy={Boolean(switchingAccountId)}
              switching={switchingAccountId === account.id} onOpen={() => setDetailId(account.id)}
              onSwitch={() => setSwitchId(account.id)} />)}
            {claude.accounts.map(account => <ClaudeAccountCard key={account.id}
              account={account} privateMode={privateMode} manager={claude} />)}
            {antigravity.accounts.map(account => <AntigravityAccountCard key={account.id}
              account={account} privateMode={privateMode} manager={antigravity} />)}
          </div>}
        <ClaudeAccountDialogs manager={claude} />
        {!desktopLayout && antigravity.dialog?.id
          ? <AntigravityPhoneDialogs manager={antigravity} privateMode={privateMode} />
          : <AntigravityAccountDialogs manager={antigravity} />}
      </div>
    </PullToRefresh>
    {detail && <AccountDetails key={detail.id} account={detail} devices={devices} privateMode={privateMode}
      onClose={() => setDetailId(null)} onUpdated={refresh}
      onSwitch={() => { setDetailId(null); setSwitchId(detail.id); }} />}
    {consumeDeviceName && <QuotaConsumptionSheet accounts={accounts} privateMode={privateMode}
      deviceName={selectUsageDevice(devices, accountDeviceId)?.name ?? consumeDeviceName}
      onClose={() => setConsumeDeviceName(null)} />}
    <AddAccountSheet open={adding} onClose={() => setAdding(false)} onAdded={refresh} />
    <AdaptiveSheet open={Boolean(target)} title={t("client.accounts.switchOnADevice")}
      subtitle={target ? (privateMode ? maskEmail(target.email) : target.email) : undefined}
      onClose={() => setSwitchId(null)}>
      {!online.length ? <Empty description={t("client.accounts.noDevicesOnlineOpenRemoteAiOnYourComputerFirst")} />
        : <div className="select-list">{online.map(device => {
          const current = device.activeAccountId === target?.id && !device.activeProviderId;
          return <button key={device.deviceId} type="button" disabled={current || Boolean(switchingAccountId)}
            onClick={() => void switchAccount(device.deviceId)}>
            <span className="device-mini-icon"><Laptop size={19} /></span>
            <span><strong>{device.name}</strong><small>{device.platform}  {t("client.accounts.online")}</small></span>
            {current ? <b className="current-pill">{t("client.accounts.current")}</b> : <ChevronRight size={18} />}
          </button>;
        })}</div>}
    </AdaptiveSheet>
  </FingerprintProvider>;
}
