import { useEffect, useRef, useState } from 'react';
import { ClientUpdatesConnection } from '../../../shared/realtime/clientUpdates';
import { AccountUsageUpdates } from '../../../shared/realtime/accountUsage';
import { clearClientUpdates, publishClientUpdate } from '../../../shared/realtime/topicStore';
import { registerCloudScreenPower } from '../../../shared/remote-desktop/screenPowerUpdates';
import type { InboxStatus, InboxUnread } from '../../../shared/mailbox/inboxUnread';
import { t } from '../../../shared/localization/browserClient';
import { fetchDashboardData, getActiveSession, getSessionEpoch, normalizeWebProviders, refreshSession } from './api';
import { useAppDispatch, useAppSelector } from './hooks';
import { dashboardPushed, dashboardUnavailable, store } from './store';
import { loadRefreshMinutes, REFRESH_INTERVAL_EVENT } from './settings/refreshInterval';
import type { AccountSummary, AuthSession, RemoteProviderSummary, UserProfile } from './types';

export function useClientUpdates(session: AuthSession | null, inbox?: InboxUnread) {
  const dispatch = useAppDispatch();
  const usageDeviceId = useAppSelector(state => state.data.accountDeviceId) ?? undefined;
  const epoch = getSessionEpoch();
  const baseUrl = session?.baseUrl;
  const [minutes, setMinutes] = useState(loadRefreshMinutes);
  const started = useRef<number>();
  useEffect(() => {
    const changed = () => setMinutes(loadRefreshMinutes());
    window.addEventListener(REFRESH_INTERVAL_EVENT, changed);
    return () => window.removeEventListener(REFRESH_INTERVAL_EVENT, changed);
  }, []);
  useEffect(() => clearClientUpdates, [epoch]);
  useEffect(() => {
    if (!baseUrl) return;
    const accessToken = () => epoch === getSessionEpoch() ? getActiveSession()?.accessToken : undefined;
    return registerCloudScreenPower({
      baseUrl, accessToken, recoverAuthentication: async token => {
        if (token && accessToken() === token) await refreshSession();
      },
    });
  }, [baseUrl, epoch]);
  useEffect(() => {
    if (!baseUrl) return;
    let active = true;
    const received = new Set<string>();
    const usage = new AccountUsageUpdates();
    const current = () => active && epoch === getSessionEpoch() && getActiveSession()?.baseUrl === baseUrl;
    const connection = new ClientUpdatesConnection({
      baseUrl, topics: ['web-accounts', 'account-usage', 'providers', 'profile', 'mailbox',
        'directories', 'releases', 'codex-status', 'port-mappings'],
      credentials: () => current() ? { accessToken: getActiveSession()!.accessToken,
        usageRefreshSeconds: minutes * 60, usageDeviceId } : undefined,
      recoverAuthentication: async token => {
        if (current() && getActiveSession()?.accessToken === token) await refreshSession();
      },
      snapshot: (topic, data) => {
        if (!current() || !data || typeof data !== 'object') return;
        received.add(topic);
        if (topic === 'web-accounts' && 'accounts' in data && Array.isArray(data.accounts)) {
          started.current = epoch;
          dispatch(dashboardPushed({ accounts: usage.apply(data.accounts as AccountSummary[]) }));
        } else if (topic === 'account-usage') {
          usage.receive(data);
          const accounts = store.getState().data.accounts;
          if (accounts.length) dispatch(dashboardPushed({ accounts: usage.apply(accounts) }));
        } else if (topic === 'profile' && 'id' in data && 'email' in data && 'role' in data) {
          dispatch(dashboardPushed({ profile: data as UserProfile }));
        } else if (topic === 'providers' && 'providers' in data && Array.isArray(data.providers)) {
          dispatch(dashboardPushed({ providers: normalizeWebProviders(data.providers as RemoteProviderSummary[]) }));
        } else if (topic === 'mailbox' && 'counts' in data && data.counts && typeof data.counts === 'object') {
          inbox?.receive(data as InboxStatus);
        } else if (['directories', 'releases', 'codex-status', 'port-mappings'].includes(topic)) publishClientUpdate(topic, data);
      },
      error: (topic, code) => {
        if (!current()) return;
        if (topic === 'port-mappings' && code === 'unknown_topic') publishClientUpdate(topic, null);
        if (topic === 'web-accounts') dispatch(dashboardUnavailable(t('client.app.anUnexpectedErrorOccurred')));
      },
      fallback: () => {
        if (!current() || started.current === epoch) return;
        started.current = epoch;
        publishClientUpdate('unavailable', true);
        void inbox?.refresh();
        void fetchDashboardData().then(data => {
          if (!current()) return;
          dispatch(dashboardPushed({
            ...(!received.has('web-accounts') && { accounts: usage.apply(data.accounts) }),
            ...(!received.has('providers') && { providers: data.providers }),
            ...(!received.has('profile') && { profile: data.profile }),
            ...(!store.getState().data.devices.length && { devices: data.devices, phones: data.phones }),
          }));
        }).catch(error => {
          if (current()) dispatch(dashboardUnavailable(error instanceof Error
            ? error.message : t('client.app.anUnexpectedErrorOccurred')));
        });
      },
    });
    connection.start();
    window.addEventListener('online', connection.retryNow);
    return () => {
      active = false;
      window.removeEventListener('online', connection.retryNow);
      connection.stop();
    };
  }, [baseUrl, epoch, dispatch, inbox, minutes, usageDeviceId]);
}
