import { InstallerReadyPrompt } from '../../../shared/downloads/InstallerReadyPrompt';
import { DeviceStatusConnection } from '../../../shared/realtime/deviceStatusConnection';
import { displayError } from '../../../shared/localization/browserClient';
import { getLocale, t, useLanguage } from '../../../shared/localization/browserClient';
import type { RemoteModelTarget } from '../../../shared/remote-chat/modelTarget';
import { profileRole } from './i18n/profile';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Dialog, Form, Input, PullToRefresh, SafeArea, SpinLoading, Toast } from "antd-mobile";
import { Dropdown, Tooltip, type MenuProps } from "antd";
import { ChevronRight, CircleGauge, Compass, LogOut, Menu, MessageCircle, MessageSquare, MonitorCog, UsersRound,
  PanelLeftClose, PanelLeftOpen, RefreshCw, Server, Settings, ShieldCheck, Sparkles, SquareTerminal, UserRound,
  type LucideIcon } from "lucide-react";
import {
  apiJson, defaultApiBaseUrl, deviceStatusWebSocketUrl, getActiveSession, parseDeviceStatusMessage, refreshSession, webMailboxScope,
} from "./api";
import { useAppDispatch, useAppSelector } from "./hooks";
import { bootstrapApp, clearAuthError, clearDataError, deviceSocketMessage, pageChanged, refreshAll,
  removeDevice, setDeviceOpenAiAuthAccount, signIn, signOut, switchDeviceAccount,
  switchDeviceProvider, switchDeviceProviderGroup } from "./store";
import type { AppPage, RemoteDevice } from "./types";
import { AdaptiveSheet } from "../../../shared/layout/AdaptiveSheet";
import { BrandMark } from "./components/BrandMark";
import { RegistrationSheet } from "./components/RegistrationSheet";
import { DeviceManagementList } from "./devices/DeviceManagementList";
import { useDeviceScreenControl } from './devices/useDeviceScreenControl';
import { useRevokeDesktopService } from './devices/useRevokeDesktopService';
import { useRemoteModelRestartPrompt } from "./devices/useRemoteModelRestartPrompt";
import { RemoteModelSwitchSheet } from "./components/RemoteModelSwitchSheet";
import { TotpPage } from "./components/TotpPage";
import { TotpSyncSwitch } from '../../../shared/totp/TotpSyncSwitch';
import { DownloadCountIcon } from '../../../shared/downloads/DownloadCountIcon';
import { DiscoveryBackButton, DiscoveryPage } from './discovery/DiscoveryPage';
import { useWebWebhookClient } from './discovery/useWebWebhookClient';
import type { WebhookDraft } from '../../../shared/webhooks/reference';
import { WebhookNotice } from './discovery/WebhookNotice';
import { inboxBadge, useWebhookPending } from '../../../shared/webhooks/pending';
import { notifyWebhook, WebhookAlerts } from '../../../shared/webhooks/WebhookAlerts';
import { PortMappingsPage } from './discovery/PortMappingsPage';
import { DiscoveryIcon } from './discovery/DiscoveryIcon';
import { desktopDiscoveryEntries, discoveryPreferences } from './discovery/tools';
import { canInitiateTablet } from '../../../shared/navigation/tabletInitiator';
import { useDiscoveryPins } from '../../../shared/navigation/useDiscoveryPins';
import { isDiscoveryPage, primaryNavigationPage } from '../../../shared/navigation/discovery';
import { AccountsPage } from "./accounts/AccountsPage";
import { SettingsPage } from "./settings/SettingsPage";
import { DownloadManagerPage } from './downloads/DownloadManagerPage';
import { LoungePage } from '../../../shared/lounge/LoungePage';
import { LoungeIcon, UnreadNavigationIcon } from '../../../shared/lounge/LoungeIcon';
import { useWebLounge } from './lounge/useWebLounge';
import { BoardsPage } from '../../../shared/boards/BoardsPage';
import { NotesPage } from '../../../shared/notes/NotesPage';
import { WorkbooksPage } from '../../../shared/workbooks/WorkbooksPage';
import { PresentationPage } from '../../../shared/presentation/PresentationPage';
import { RecentWorkbooksContext } from '../../../shared/workbooks/useWorkbookPreview';
import { useWebLibraries } from './discovery/useWebLibraries';
import { useWebMap } from './discovery/useWebMap';
import { browserDocument } from '@remoteai/mind-elixir/browser.js';
import mapScriptUrl from '@remoteai/mind-elixir/runtime.js?url';
import { MindMapPage } from '../../../shared/mind-map/MindMapPage';
import { ExtensionMarketContext } from "../../../shared/browser/extensions/market";
import { BookmarkProvider } from '../../../shared/browser/bookmarks/context';
import { BrowserPage } from '../../../shared/browser/BrowserPage';
import { WebsiteDownloadsContext } from '../../../shared/browser/downloads/context';
import { useWebsiteDownloads } from './downloads/useWebsiteDownloads';
import { useMailDownloads } from './downloads/useMailDownloads';
import { BrowserNavigationProvider } from '../../../shared/browser/BrowserNavigationProvider';
import { RetainedView } from '../../../shared/RetainedView';
import { Globe } from 'lucide-react';
import { RemoteDesktopMenuIcon } from '../../../shared/navigation/RemoteDesktopMenuIcon';
import { LoungeAvatar } from '../../../shared/lounge/LoungeAvatar';
import { accountLabel } from '../../../shared/lounge/accountLabel';
import { downloadOwner } from '../../../shared/downloads/manager';
import { isDocumentModule } from '../../../shared/conversation/discoveryDocument';
import { DiscoveryReferenceProvider, isReferencePage } from '../../../shared/chat/DiscoveryReferences';
import { useSyncDownloadAccount } from '../../../shared/conversation/sync/useSyncDownloadAccount';
import { WebSyncDownloads } from './chat/useWebSyncHosts';
import { useClientUpdates } from './useClientUpdates';
import { useTotpVault } from "./useTotpVault";
import { useWebAccountBinding } from "./totp/useWebAccountBinding";
import { WebAccountBindingDialog } from "./totp/WebAccountBindingDialog";
import { ChatPage } from "./chat/ChatPage";
import { PrimaryPagePager } from './navigation/PrimaryPagePager';
import { WebMailbox, useWebMailbox } from './discovery/WebMailbox';
import { useMailPush } from './notifications/useMailPush';
import { useInboxUnread } from '../../../shared/mailbox/useInboxUnread';
import { useMobileTabNavigation, type MobileTab } from '../../../shared/navigation/useMobileTabNavigation';
import { useDesktopLayout, usePanelVisibility } from "../../../shared/layout/useDesktopLayout";
import { useChatViewport } from './chat/useChatViewport';
import { useUnreadBadge } from '../../../shared/notifications/useUnreadBadge';
import { useAppBadge } from './notifications/useAppBadge';
import { AgreementConsent } from '../../../shared/legal/AgreementConsent';
import { useAgreementConsent } from '../../../shared/legal/useAgreementConsent';

const WebRemoteDesktopPage = lazy(() => import('./chat/WebRemoteDesktopPage'));
const WebTabletDisplayPage = lazy(() => import('./chat/WebTabletDisplayPage'));
const Webhooks = lazy(() => import('./discovery/Webhooks'));
const PULL_REFRESH_TEXT = {
  get pulling() { return t("client.accounts.pullToRefresh"); },
  get canRelease() { return t("client.accounts.releaseToRefresh"); },
  get refreshing() { return t("client.accounts.refreshing"); },
  get complete() { return t("client.accounts.refreshed"); },
} as const;

function LoginView() {
  const language = useLanguage();
  const consent = useAgreementConsent();
  const dispatch = useAppDispatch();
  const { submitting, error } = useAppSelector((state) => state.auth);
  const [baseUrl, setBaseUrl] = useState(defaultApiBaseUrl);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showServer, setShowServer] = useState(false);
  const [showRegistration, setShowRegistration] = useState(false);

  const submit = async () => {
    if (submitting) return;
    if (!email.trim() || !password) {
      Toast.show({ icon: "fail", content: t("client.app.enterYourEmailAndPassword") });
      return;
    }
    await consent.request('login', async () => {
      try {
        await dispatch(signIn({ baseUrl, email, password })).unwrap();
        Toast.show({ icon: "success", content: t("client.app.welcomeBack") });
      } catch {
        // The Redux state renders the actionable server error.
      }
    });
  };

  return <main className="login-page">
    <section className="login-story">
      <div className="story-grid" />
      <div className="brand-lockup light"><BrandMark /><b>Remote AI</b></div>
      <div className="story-copy">
        <span className="eyebrow"><Sparkles size={14} />  {t("client.app.everyAccountAtAGlance")}</span>
        <h1>{t("client.app.awayFromYourDesk")}<br />{t("client.app.stillInControl")}</h1>
        <p>{t("client.app.viewAccountUsageCheckYourDevicesAndSwitchDesktopAccounts")}</p>
        <div className="story-points">
          <span><CircleGauge size={17} />  {t("client.app.liveUsage")}</span>
          <span><MonitorCog size={17} />  {t("client.app.remoteControl")}</span>
          <span><ShieldCheck size={17} />  {t("client.app.secureSignIn")}</span>
        </div>
      </div>
      <small>{t("client.app.stayConnectedSwitchFreely")}</small>
    </section>
    <section className="login-panel">
      <div className="mobile-login-brand brand-lockup">
        <BrandMark />
        <b>Remote AI</b><span className="login-web-badge">Web</span>
      </div>
      <div className="login-form-wrap">
        <span className="login-kicker">{t("client.app.cloudDashboard")}</span>
        <h2>{t("client.app.welcomeBack")}</h2>
        <p className="login-intro">{t("client.app.signInToManageYourUsageAndDevicesFromAnywhere")}</p>
        <Form className="login-form" layout="vertical" footer={<div className="login-actions">
          <Button className="login-register" color="primary" fill="outline" size="large"
            type="button" onClick={() => setShowRegistration(true)}>{t("client.app.signUp")}</Button>
          <Button block color="primary" size="large" loading={submitting} disabled={submitting}
            onClick={submit}>{t("client.app.signIn")}</Button>
        </div>}>
          <Form.Item label={t("client.app.email")}>
            <Input value={email} onChange={(value) => { setEmail(value); dispatch(clearAuthError()); }}
              type="email" inputMode="email" autoCapitalize="none"
              aria-label={t("client.app.email")} autoComplete="email" placeholder="name@example.com" clearable />
          </Form.Item>
          <Form.Item label={t("client.accounts.password")}>
            <Input value={password} onChange={(value) => { setPassword(value); dispatch(clearAuthError()); }}
              type="password" aria-label={t("client.accounts.password")} autoComplete="current-password" placeholder={t("client.app.enterYourPassword")}
              onEnterPress={() => void submit()} clearable />
          </Form.Item>
          <button type="button" className="server-toggle" aria-expanded={showServer}
            aria-controls="login-server" onClick={() => setShowServer((value) => !value)}>
            <Server size={15} /> {showServer ? t("client.app.hideServerSettings") : t("client.app.connectToAnotherServer")} <ChevronRight size={14} />
          </button>
          <div id="login-server" hidden={!showServer}>
            {showServer ? <Form.Item label={t("client.app.serverAddress")} help={t("client.app.onlyChangeThisIfYouUseYourOwnServer")}>
              <Input value={baseUrl} onChange={setBaseUrl} type="url" inputMode="url" aria-label={t("client.app.serverAddress")}
                autoCapitalize="none" placeholder="https://api.example.com" clearable />
            </Form.Item> : null}
          </div>
          <AgreementConsent consent={consent} language={language} disabled={submitting} />
          {error ? <div className="form-error" role="alert">{displayError(error)}</div> : null}
        </Form>
        <div className="login-security"><ShieldCheck size={16} /><span>{t("client.app.aSecureConnectionForYourAccounts")}</span></div>
      </div>
    </section>
    <RegistrationSheet open={showRegistration} onClose={() => setShowRegistration(false)} />
  </main>;
}

function DevicesPage({ onOpenDesktop }: { onOpenDesktop: (deviceId: string) => void }) {
  const screenControl = useDeviceScreenControl();
  const revokeService = useRevokeDesktopService();
  useLanguage();
  const dispatch = useAppDispatch();
  const {
    accounts,
    providers,
    devices,
    refreshing,
    deletingDeviceId,
    switchingAccountId,
    switchingProvider,
    switchingOpenAiAuth,
  } = useAppSelector((state) => state.data);
  const promptModelRestart = useRemoteModelRestartPrompt();
  const [authDeviceId, setAuthDeviceId] = useState<string | null>(null);
  const [modelSelection, setModelSelection] = useState<{ deviceId: string; onBack?: () => void } | null>(null);
  const modelDeviceId = modelSelection?.deviceId ?? null;
  const authDevice = devices.find((item) => item.deviceId === authDeviceId) ?? null;
  const modelDevice = devices.find((item) => item.deviceId === modelDeviceId) ?? null;
  const closeModel = () => setModelSelection(null);
  const returnToOptions = modelSelection?.onBack;
  const sorted = useMemo(() => [...devices].sort((left, right) => Number(right.online) - Number(left.online)
    || Date.parse(right.lastSeenAt) - Date.parse(left.lastSeenAt)), [devices]);
  const performRefresh = useCallback(async () => {
    try { await dispatch(refreshAll()).unwrap(); }
    catch { /* The global error toast reports the failure. */ }
  }, [dispatch]);

  const deleteDevice = async (device: RemoteDevice) => {
    if (device.online || deletingDeviceId) return;
    const confirmed = await Dialog.confirm({
      title: t("client.app.removeThisDevice"),
      content: t("client.app.willReappearWhenItSignsInToTheDesktopApp", { value1: device.name }),
      confirmText: t("client.app.removeDevice"),
    });
    if (!confirmed) return;
    try {
      await dispatch(removeDevice(device.deviceId)).unwrap();
      Toast.show({ icon: "success", content: t("client.app.deviceRemoved") });
    } catch { /* Global toast */ }
  };

  const switchOfficialModel = async (deviceId: string, accountId: string, target: RemoteModelTarget = 'proxy') => {
    try {
      const result = await dispatch(switchDeviceAccount({ deviceId, accountId, target })).unwrap();
      Toast.show({ icon: "success", content: target === 'gui'
        ? t("client.app.codexGuiModelSwitched") : t("client.app.proxyApiModelSwitched") });
      if (result.result.requiresRestart) {
        window.setTimeout(() => void promptModelRestart(deviceId), 0);
      }
      return true;
    } catch {
      return false;
    }
  };

  const switchProviderModel = async (deviceId: string, providerId: string, target: RemoteModelTarget = 'proxy') => {
    try {
      const result = await dispatch(switchDeviceProvider({ deviceId, providerId, target })).unwrap();
      Toast.show({ icon: "success", content: target === 'gui'
        ? t("client.app.codexGuiModelSwitched") : t("client.app.proxyApiModelSwitched") });
      if (result.result.requiresRestart) {
        window.setTimeout(() => void promptModelRestart(deviceId), 0);
      }
      return true;
    } catch {
      return false;
    }
  };

  const switchProviderGroup = async (deviceId: string, group: string) => {
    try {
      const result = await dispatch(switchDeviceProviderGroup({ deviceId, group })).unwrap();
      Toast.show({ icon: "success", content: t("client.app.startedGroup", { value1: group }) });
      if (result.result.requiresRestart) {
        window.setTimeout(() => void promptModelRestart(deviceId), 0);
      }
      return true;
    } catch {
      return false;
    }
  };

  return <>
    <PullToRefresh onRefresh={performRefresh} renderText={(status) => PULL_REFRESH_TEXT[status]}>
      <DeviceManagementList devices={sorted} accounts={accounts} providers={providers}
        onOpenDesktop={onOpenDesktop}
        onBack={() => dispatch(pageChanged('discover'))}
        screenControl={screenControl}
        refreshing={refreshing} onRefresh={performRefresh} deletingDeviceId={deletingDeviceId}
        switchingModelDeviceId={switchingProvider?.deviceId ?? (switchingAccountId ? modelDeviceId : null)}
        switchingAuthDeviceId={switchingOpenAiAuth?.deviceId ?? null}
        onSwitchModel={(deviceId, onBack) => setModelSelection({ deviceId, onBack })}
        onSelectAuthAccount={setAuthDeviceId}
        onDelete={(device) => void deleteDevice(device)} onRevokeService={device => void revokeService(device)} />
    </PullToRefresh>
    <RemoteModelSwitchSheet
      key={modelDeviceId ?? 'closed'}
      device={modelDevice}
      accounts={accounts}
      providers={providers}
      switchingAccountId={switchingAccountId}
      switchingProviderId={switchingProvider
        && switchingProvider.deviceId === modelDevice?.deviceId
        ? switchingProvider.providerId : null}
      onClose={closeModel}
      onBack={returnToOptions ? () => { closeModel(); returnToOptions(); } : undefined}
      onSwitchAccount={switchOfficialModel}
      onSwitchProvider={switchProviderModel}
      onSwitchProviderGroup={switchProviderGroup}
    />
    <AdaptiveSheet open={Boolean(authDevice)} title={t("client.app.proxySignInAccount")}
      subtitle={authDevice ? t("client.app.selectingAnAccountWillRestartChatgptCodex", { value1: authDevice.name }) : undefined}
      onClose={() => setAuthDeviceId(null)}>
      <div className="select-list account-select-list">{accounts.map((account) => {
        const current = authDevice?.openaiAuthAccountId === account.id;
        return <button type="button" disabled={current || Boolean(switchingOpenAiAuth)} key={account.id}
          onClick={async () => {
            try {
              await dispatch(setDeviceOpenAiAuthAccount({
                deviceId: authDevice!.deviceId,
                accountId: account.id,
              })).unwrap();
              Toast.show({ icon: "success", content: t("client.app.proxySignInUpdated") });
              setAuthDeviceId(null);
            } catch { /* Global toast */ }
          }}>
          <span className="account-initial">{account.email.slice(0, 2).toUpperCase()}</span>
          <span><strong>{account.email}</strong><small>{account.plan || "ChatGPT"}</small></span>
          {current ? <b className="current-pill">{t("client.accounts.current")}</b> : <ChevronRight size={18} />}
        </button>;
      })}</div>
    </AdaptiveSheet>
  </>;
}

const navItems: Array<{ key: MobileTab; label: string; icon: LucideIcon; mobileIcon?: LucideIcon }> = [
  { key: "chat", get label() { return t("client.agentHub.title"); }, icon: SquareTerminal, mobileIcon: MessageCircle },
  { key: "browser", get label() { return t('client.configLabels.browser'); }, icon: Globe },
  { key: "accounts", get label() { return t("client.app.accounts"); }, icon: UserRound, mobileIcon: UsersRound },
  { key: "discover", get label() { return t("client.discovery.title"); }, icon: Compass },
  { key: "settings", get label() { return t("client.app.settings"); }, icon: Settings },
];
const MOBILE_NAVIGATION_ICON_SIZE = 25;

function AppShell() {
  const language = useLanguage();
  const [menuVisible, setMenuVisible] = usePanelVisibility('main-menu');
  const [chatFocused, setChatFocused] = useState(false);
  const dispatch = useAppDispatch();
  const { session } = useAppSelector((state) => state.auth);
  const lounge = useWebLounge(session);
  const downloadScope = session ? downloadOwner(session) : undefined;
  const { notes, boards, workbooks } = useWebLibraries(session, lounge.controller.attachments, downloadScope ?? '');
  const mindMap = useWebMap(session, lounge.controller.attachments);
  const { page, previousPage, profile, accounts, devices, phones, refreshing, error }
    = useAppSelector((state) => state.data);
  const [desktopDeviceId, setDesktopDeviceId] = useState<string>();
  const [inboxThread, setInboxThread] = useState<{
    scope: string; deviceId: string; threadId: string; draft?: WebhookDraft;
  }>();
  useEffect(() => { if (page !== 'chat') setInboxThread(undefined); }, [page]);
  const [settingsSearchHost, setSettingsSearchHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => { setDesktopDeviceId(undefined); }, [page, session?.baseUrl, session?.email]);
  useSyncDownloadAccount(session ? downloadOwner(session) : '');
  useMailDownloads(session);
  const desktopLayout = useDesktopLayout();
  useEffect(() => {
    if (!desktopLayout && page === 'android-display') dispatch(pageChanged('discover'));
    if (page === 'tablet-display' && (!desktopLayout || !canInitiateTablet)) dispatch(pageChanged('discover'));
    if (desktopLayout && page === 'port-mappings') dispatch(pageChanged('discover'));
  }, [desktopLayout, dispatch, page]);
  const pins = useDiscoveryPins(discoveryPreferences);
  const mailbox = useWebMailbox(session);
  const [mailOpenCount, setMailOpenCount] = useState(0);
  const openMail = useCallback(() => {
    setMailOpenCount(count => count + 1);
    dispatch(pageChanged('mailbox'));
  }, [dispatch]);
  const mailNotificationAction = useMailPush(webMailboxScope(session), mailbox?.client.inboxUnread, openMail);
  const mailUnread = useInboxUnread(mailbox?.client.inboxUnread);
  useClientUpdates(session, mailbox?.client.inboxUnread);
  const webhooks = useWebWebhookClient(session);
  const webhookPending = useWebhookPending(webhooks.client?.pending);
  const unreadBadge = useUnreadBadge(session ? JSON.stringify([session.baseUrl, session.email]) : '', lounge.state, mailUnread);
  const discoveryUnread = lounge.state.unread + mailUnread + webhookPending;
  useAppBadge(unreadBadge.count + webhookPending, !desktopLayout);
  const [browserTabBarHost, setBrowserTabBarHost] = useState<HTMLDivElement | null>(null);
  const browserReturnPage = page === 'browser' &&
    (previousPage === 'mailbox' || previousPage === 'lounge' || previousPage === 'webhooks'
      || (previousPage && isDocumentModule(previousPage)))
    ? previousPage : undefined;
  const downloadsBack = useRef<'discover' | 'browser' | 'notes'>('discover');
  const openBrowserDownloads = useCallback(() => {
    downloadsBack.current = 'browser';
    dispatch(pageChanged('downloads'));
  }, [dispatch]);
  const websiteDownloads = useWebsiteDownloads(!desktopLayout && session ? downloadOwner(session) : undefined,
    openBrowserDownloads);
  useChatViewport(page === 'lounge' && !desktopLayout);
  const totpManager = useTotpVault(session);
  const totpBinding = useWebAccountBinding(session, accounts, totpManager);
  const desktopShortcut = page === 'lounge' || page === 'remote-desktop'
    || discoveryPreferences.accepts(page) && pins.pinned.includes(page);
  const activeNavigationPage = (desktopLayout ? desktopShortcut : page === 'browser') ? page : primaryNavigationPage(page);
  const changePage = useCallback((next: AppPage) => { dispatch(pageChanged(next)); }, [dispatch]);
  const { selectTab, suspended } = useMobileTabNavigation(page, desktopLayout ? undefined : downloadScope, changePage);
  const openAccounts = useCallback(() => changePage('accounts'), [changePage]);

  useEffect(() => {
    if (!error) return;
    Toast.show({ icon: "fail", content: displayError(error) });
    dispatch(clearDataError());
  }, [dispatch, error]);

  useEffect(() => {
    if (!session) return;
    const connection = new DeviceStatusConnection({
      url: () => deviceStatusWebSocketUrl(session.baseUrl),
      subscribe: () => {
        const latest = getActiveSession();
        if (!latest || latest.baseUrl !== session.baseUrl || latest.email !== session.email) {
          connection.stop();
          throw new Error('Subscription session changed');
        }
        return JSON.stringify({ type: 'subscribe-devices', accessToken: latest.accessToken,
          capabilities: ['webhooks-account-v1'] });
      },
      recoverAuthentication: async () => {
        if (getActiveSession() === session) await refreshSession();
      },
      message: data => {
        const message = parseDeviceStatusMessage(data, true);
        if (message?.type === 'webhook-message' || message?.type === 'webhook-changed') {
          notifyWebhook(message.type);
          return false;
        }
        if (message) dispatch(deviceSocketMessage(message));
        if (message?.type === 'devices-snapshot') notifyWebhook('webhook-changed');
        return message?.type === 'devices-snapshot';
      },
    });
    connection.start();
    window.addEventListener('online', connection.retryNow);
    return () => {
      window.removeEventListener('online', connection.retryNow);
      connection.stop();
    };
  }, [dispatch, session]);


  const userMenu: MenuProps["items"] = [
    { key: "settings", label: t("client.app.accountSettings"), icon: <Settings size={16} />, onClick: () => dispatch(pageChanged("settings")) },
    ...(profile?.role === "admin" ? [{ key: "admin", label: t("client.app.adminConsole"), icon: <ShieldCheck size={16} />, onClick: () => window.location.assign(`${session?.baseUrl ?? window.location.origin}/admin`) }] : []),
    { type: "divider" as const },
    { key: "logout", label: t("client.app.signOut"), danger: true, icon: <LogOut size={16} />, onClick: () => void dispatch(signOut()) },
  ];

  const pageDescriptions: Record<Exclude<AppPage,
    'chat' | 'downloads' | 'lounge' | 'browser' | 'mailbox' | 'token-summary' | 'files' | 'ssh' | 'mind-map' | 'notes'
    | 'remote-desktop' | 'ports' | 'port-mappings' | 'android-display' | 'tablet-display' | 'webhooks' | 'boards' | 'workbooks'
    | 'presentations' | 'settings'>, string> = {
    accounts: t("client.app.welcomeBackYourAccountsAtAGlance"),
    discover: t('client.discovery.title'),
    devices: t("client.app.viewAndControlYourDesktopDevices"), totp: t("client.app.manageAndSyncYour2faCodes"),
  };
  const openDiscoveryTool = (destination: AppPage) => {
    downloadsBack.current = 'discover';
    dispatch(pageChanged(destination));
  };
  const discoveryPage = <DiscoveryPage owner={downloadScope} loungeUnread={lounge.state.unread}
    mailUnread={mailUnread} webhookPending={webhookPending} pins={pins} onOpen={card => {
      openDiscoveryTool(card);
      // These cards are not registered in the discovery analytics contract.
      if (card === 'android-display' || card === 'tablet-display' || card === 'presentations' || card === 'webhooks') {
        return;
      }
      // Sidebar shortcuts use openDiscoveryTool too. Only the list reports a card click.
      const platform = desktopLayout ? 'web-desktop' : 'web-mobile';
      void apiJson<void>('/api/v1/discovery/clicks', {
        method: 'POST', body: JSON.stringify({ card, platform }), keepalive: true,
      }).catch(() => undefined);
    }} />;
  const otherPages = {
    mailbox: null,
    boards: null,
    notes: null,
    workbooks: null,
    presentations: null,
    'mind-map': null,
    browser: null,
    'remote-desktop': null,
    lounge: null,
    discover: discoveryPage, 'token-summary': discoveryPage, ssh: null, files: null, ports: null,
    'port-mappings': <PortMappingsPage onBack={() => dispatch(pageChanged('discover'))} />,
    'android-display': null, 'tablet-display': null,
    webhooks: null,
    downloads: session && <><WebSyncDownloads session={session} devices={devices} />
      <DownloadManagerPage owner={downloadOwner(session)} fromDiscovery={downloadsBack.current === 'discover'}
        onOpenMap={read => { mindMap.openDownload(read); dispatch(pageChanged('mind-map')); }}
        onReference={() => { dispatch(pageChanged('chat')); downloadsBack.current = 'discover'; }} onBack={() => {
        dispatch(pageChanged(downloadsBack.current)); downloadsBack.current = 'discover';
      }} /></>,
    accounts: session && <AccountsPage session={session} />, devices: <DevicesPage onOpenDesktop={setDesktopDeviceId} />,
    totp: <TotpPage manager={totpManager} badges={totpBinding.badges}
      onBack={() => dispatch(pageChanged('discover'))} />,
    settings: <SettingsPage totpManager={totpManager} loungeController={lounge.controller}
      searchHost={settingsSearchHost} />,
  };
  const pageTitle = page === 'devices' ? t('client.app.devices')
    : page === 'totp' ? t('client.discovery.twoFactor') : navItems.find(item => item.key === page)?.label;
  const chatPageActive = page === 'chat' || page === 'ssh' || page === 'files' || page === 'ports'
    || page === 'android-display';
  const shellClass = ['app-shell', chatPageActive && 'chat-active',
    page === 'remote-desktop' && 'remote-desktop-active', page === 'mind-map' && 'mind-map-active',
    page === 'boards' && 'boards-active', page === 'webhooks' && 'webhooks-active',
    page === 'tablet-display' && 'tablet-display-active',
    (page === 'notes' || page === 'workbooks' || page === 'presentations') && 'notes-active',
    page === 'lounge' && 'lounge-active', page === 'mailbox' && 'mailbox-active', page === 'browser' && 'browser-active',
    (page === 'discover' || page === 'token-summary') && 'discovery-active',
    !menuVisible && 'main-menu-collapsed', page === 'chat' && chatFocused && 'chat-focused'].filter(Boolean).join(' ');
  const MenuToggleIcon = menuVisible ? PanelLeftClose : PanelLeftOpen;
  const menuToggle = <button type="button" className="main-menu-toggle"
    aria-label={menuVisible ? t("client.app.collapseMainMenu") : t("client.app.expandMainMenu")}
    aria-expanded={menuVisible} onClick={() => setMenuVisible(value => !value)}>
    <MenuToggleIcon size={20} /></button>;
  const toggleInBrowser = page === 'browser' && desktopLayout;
  const pinnedTools = desktopDiscoveryEntries
    .filter(entry => desktopLayout || entry.page !== 'tablet-display')
    .filter(entry => pins.pinned.includes(entry.page) && entry.page !== 'browser')
    .map(entry => ({ key: entry.page, label: t(entry.label), icon: entry.Icon }));
  const sidebarItems = [
    ...navItems.filter(item => item.key !== 'browser' || pins.pinned.includes('browser')),
    { key: 'remote-desktop', label: t('client.remoteDesktop.remoteDesktop'), icon: RemoteDesktopMenuIcon },
    ...pinnedTools.filter(item => item.key !== 'downloads'),
    { key: 'lounge', label: t('client.lounge.title'), icon: MessageSquare },
    ...pinnedTools.filter(item => item.key === 'downloads'),
  ] as const;
  return <ExtensionMarketContext.Provider value={session?.baseUrl}><BookmarkProvider scope={session ? JSON.stringify([session.baseUrl, session.email]) : 'guest'}
    channel={session ? lounge.controller.bookmarks : undefined}>
    <RecentWorkbooksContext.Provider value={workbooks.recents}>
    <BrowserNavigationProvider downloadOwner={downloadScope} onOpen={() => dispatch(pageChanged('browser'))}>
    <DiscoveryReferenceProvider owner={downloadScope ?? ''} page={page}
      openChat={() => dispatch(pageChanged('chat'))} report={content => Toast.show({ icon: 'fail', content })}>
    <div className={shellClass}>
    {webhooks.client && desktopLayout && <WebhookAlerts key={webhooks.scope} active={page === 'webhooks'}
      openInbox={() => dispatch(pageChanged('webhooks'))} />}
    {webhooks.client && !desktopLayout && page !== 'webhooks' && suspended !== 'webhooks'
      && browserReturnPage !== 'webhooks' &&
      <WebhookNotice key={webhooks.scope} open={() => dispatch(pageChanged('webhooks'))} />}
    {downloadScope && <InstallerReadyPrompt owner={downloadScope} />}
    {totpManager.initialized && !totpManager.syncing && totpBinding.prompt
      && <WebAccountBindingDialog prompt={totpBinding.prompt} desktop={desktopLayout} />}
    {toggleInBrowser && <div className="pm-browser browser-tabstrip-host" ref={setBrowserTabBarHost} />}
    <aside className="desktop-sidebar">
      <div className="desktop-sidebar-heading">
        <div className="brand-lockup"><BrandMark />
          <b>Remote AI</b></div>
        {!toggleInBrowser && menuToggle}
      </div>
      <nav>{sidebarItems.map(item => {
        const badge = inboxBadge(item.key, pins.pinned, mailUnread, webhookPending);
        return <Tooltip key={item.key} placement="right"
        title={menuVisible ? undefined : item.label}>
        <button type="button" aria-label={item.label} aria-current={activeNavigationPage === item.key ? 'page' : undefined}
          aria-description={badge > 0 ? String(badge) : undefined}
          className={`sidebar-nav-${item.key}${activeNavigationPage === item.key ? ' active' : ''}`}
          onClick={() => openDiscoveryTool(item.key)}>
          {badge > 0
            ? <UnreadNavigationIcon unread={badge}><item.icon size={19} /></UnreadNavigationIcon>
            : item.key === 'discover' || item.key === 'downloads'
            ? <DownloadCountIcon owners={[downloadScope]}><item.icon size={19} /></DownloadCountIcon>
            : item.key === 'lounge' ? <LoungeIcon unread={lounge.state.unread} /> : <item.icon size={19} />}
          <span>{item.label}</span>
        </button>
      </Tooltip>;
      })}
      </nav>
      <Tooltip placement="right" title={menuVisible ? undefined : t("client.app.accountMenu")}>
        <Dropdown menu={{ items: userMenu }} trigger={["click"]}>
          <button type="button" className="sidebar-profile" aria-label={t("client.app.accountMenu")}>
            <LoungeAvatar user={lounge.state.user ?? { id: '', account: profile?.email || session?.email || '' }} />
            <div><strong>{accountLabel(profile?.email || session?.email || '')}</strong>
              <small>{profileRole(profile)}</small></div>
            <Menu size={17} />
          </button>
        </Dropdown>
      </Tooltip>
    </aside>
    <div className="content-shell">
      {page !== 'chat' && page !== 'downloads' && page !== 'lounge' && page !== 'browser' && page !== 'mailbox'
        && page !== 'token-summary' && page !== 'files' && page !== 'ssh' && page !== 'remote-desktop' && page !== 'mind-map'
        && page !== 'notes' && page !== 'boards' && page !== 'ports' && page !== 'workbooks'
        && page !== 'tablet-display' && page !== 'android-display' && page !== 'presentations' && page !== 'port-mappings' && page !== 'webhooks'
        && <header className="desktop-topbar"><div>
        <span>{pageTitle}</span>{page !== 'settings' && <strong>{pageDescriptions[page]}</strong>}</div>
        {desktopLayout && page === 'settings' && <div className="settings-search-host" ref={setSettingsSearchHost} />}
        <div>{page === 'totp' && <TotpSyncSwitch enabled={totpManager.cloudSyncEnabled}
          loading={totpManager.syncing} onChange={totpManager.setCloudSyncEnabled}
          copy={{ label: t('client.app.sync2faKeys'), on: t('client.settings.on'), off: t('client.settings.off') }} />}
          <Tooltip title={t("client.app.refreshAllData")}><button className="icon-button" type="button"
          onClick={() => void dispatch(refreshAll())}>
          <RefreshCw size={18} className={refreshing ? "spin" : ""} /></button></Tooltip>
          <span className="topbar-date">{new Intl.DateTimeFormat(getLocale(),
            { month: "long", day: "numeric", weekday: "short" }).format(new Date())}</span></div></header>}
      <main className="main-content">
        <PrimaryPagePager page={page} onChange={selectTab} pages={{
          chat: session && <ChatPage key={session.baseUrl + session.email} phones={phones}
            session={session} devices={devices}
            inboxThread={inboxThread?.scope === downloadScope ? inboxThread : undefined}
            focusMode={{ focused: chatFocused, onToggleFocus: () => setChatFocused(value => !value) }}
            reportChatUnread={unreadBadge.reportChatUnread}
            hideCompanionPet={page === 'remote-desktop'}
            deviceDesktop={page === 'devices' && desktopDeviceId
              ? { deviceId: desktopDeviceId, close: () => setDesktopDeviceId(undefined) } : undefined}
            acceptBrowserAnnotation={page === 'browser'}
            acceptDownload={isReferencePage(page) || (!desktopLayout && (page === 'downloads' || page === 'files'))}
            openAccounts={openAccounts}
            filesBack={page === 'files' ? () => dispatch(pageChanged('discover')) : undefined}
            androidBack={page === 'android-display' ? () => dispatch(pageChanged('discover')) : undefined}
            portsBack={page === 'ports' ? () => dispatch(pageChanged('discover')) : undefined}
            active={chatPageActive} tokenSummary={page === 'token-summary'}
            sshDiscovery={page === 'ssh'} closeSshDiscovery={() => dispatch(pageChanged('discover'))}
            closeTokenSummary={() => dispatch(pageChanged('discover'))} />,
          accounts: otherPages.accounts, discover: discoveryPage, settings: otherPages.settings,
        }}>
        {isDiscoveryPage(page)
          && !['files', 'ports', 'port-mappings', 'android-display', 'tablet-display', 'webhooks', 'downloads', 'token-summary', 'lounge', 'totp',
            'devices', 'ssh', 'browser', 'mailbox', 'mind-map', 'notes', 'boards', 'workbooks', 'presentations']
            .includes(page)
          && <DiscoveryBackButton onBack={() => dispatch(pageChanged('discover'))} />}
        {(page === 'lounge' || browserReturnPage === 'lounge') &&
          <LoungePage controller={lounge.controller} mobile={!desktopLayout} active={page === 'lounge'}
            onBack={() => dispatch(pageChanged('discover'))} />}
        {downloadScope && (page === 'mind-map' || suspended === 'mind-map' || browserReturnPage === 'mind-map') &&
          <MindMapPage key={'mind-map:' + mindMap.options.scope} library={mindMap} active={page === 'mind-map'}
            mobile={!desktopLayout}
            downloadOwner={downloadScope} html={browserDocument(mapScriptUrl)}
            onBack={() => dispatch(pageChanged('discover'))} />}
        {session && (page === 'webhooks' || suspended === 'webhooks' || browserReturnPage === 'webhooks') &&
          <Suspense fallback={null}>
            <Webhooks key={webhooks.scope} client={webhooks.client} active={page === 'webhooks'}
              mobile={!desktopLayout} onBack={() => dispatch(pageChanged('discover'))}
              onOpenThread={(deviceId, threadId, draft) => {
                setInboxThread({ scope: downloadOwner(session), deviceId, threadId, draft });
                dispatch(pageChanged('chat'));
              }} />
          </Suspense>}
        {session && mailbox && (page === 'mailbox' || suspended === 'mailbox' || browserReturnPage === 'mailbox') &&
          <div style={{ display: page === 'mailbox' ? 'contents' : 'none' }}>
            <WebMailbox key={JSON.stringify([session.baseUrl, session.email, mailOpenCount])} session={session} client={mailbox} notificationAction={mailNotificationAction}
              active={page === 'mailbox'} onBack={() => dispatch(pageChanged('discover'))} />
          </div>}
        <RetainedView active={page === 'boards'} key={'boards:' + boards.options.scope}>
          <BoardsPage library={boards} mobile={!desktopLayout} onBack={() => dispatch(pageChanged('discover'))} />
        </RetainedView>
        <RetainedView active={page === 'notes'} key={'notes:' + notes.options.scope}>
          <NotesPage library={notes} mobile={!desktopLayout} onBack={() => dispatch(pageChanged('discover'))}
            downloads={{ owner: downloadScope ?? '', open: () => {
              downloadsBack.current = 'notes'; dispatch(pageChanged('downloads'));
            } }} />
        </RetainedView>
        <RetainedView active={page === 'workbooks'} key={'workbooks:' + notes.options.scope}>
          <WorkbooksPage library={workbooks} mobile={!desktopLayout}
            onBack={() => dispatch(pageChanged('discover'))} />
        </RetainedView>
        <RetainedView active={page === 'presentations'} key={'presentations:' + notes.options.scope}>
          <PresentationPage scope={notes.options.scope} mobile={!desktopLayout}
            onBack={() => dispatch(pageChanged('discover'))} />
        </RetainedView>
        <RetainedView active={page === 'browser'}>
          <WebsiteDownloadsContext.Provider value={websiteDownloads}>
            <BrowserPage onReferenced={() => dispatch(pageChanged('chat'))} language={language} active={page === 'browser'}
              sidebarToggle={toggleInBrowser && menuToggle} tabBarHost={browserTabBarHost}
              homeBaseUrl={session?.baseUrl} returnTo={browserReturnPage}
              onClose={() => dispatch(pageChanged(browserReturnPage ?? 'discover'))} />
          </WebsiteDownloadsContext.Provider>
        </RetainedView>
        {session && desktopLayout && canInitiateTablet && page === 'tablet-display' && <Suspense fallback={null}>
          <WebTabletDisplayPage session={session} devices={devices} phones={phones}
            refresh={() => void dispatch(refreshAll())}
            onBack={() => dispatch(pageChanged('discover'))} />
        </Suspense>}
        {session && <RetainedView active={page === 'remote-desktop'}
          key={JSON.stringify([session.baseUrl, session.email])}>
          <Suspense fallback={null}>
            <WebRemoteDesktopPage session={session} devices={devices} />
          </Suspense>
        </RetainedView>}
        {page !== 'chat' && page !== 'accounts' && page !== 'discover' && page !== 'settings' && otherPages[page]}
        </PrimaryPagePager>
      </main>
    </div>
    <div className="mobile-tabbar">
      <div className="mobile-tabbar-items" role="tablist">
        {navItems.map(({ key, label, icon, mobileIcon: MobileIcon = icon }) => <button key={key} type="button" role="tab"
          className="mobile-tab" aria-label={label} aria-selected={key === activeNavigationPage}
          aria-description={key === 'discover' && discoveryUnread > 0 ? String(discoveryUnread) : undefined}
          onClick={() => selectTab(key)}>
          {key === 'discover'
            ? <DiscoveryIcon owner={downloadScope} unread={discoveryUnread} size={MOBILE_NAVIGATION_ICON_SIZE} />
            : <MobileIcon size={MOBILE_NAVIGATION_ICON_SIZE} aria-hidden="true" />}
        </button>)}
      </div><SafeArea position="bottom" />
    </div>
  </div></DiscoveryReferenceProvider></BrowserNavigationProvider></RecentWorkbooksContext.Provider>
  </BookmarkProvider></ExtensionMarketContext.Provider>;
}

export default function App() {
  useLanguage();
  const dispatch = useAppDispatch();
  const { session, initialized } = useAppSelector((state) => state.auth);
  useEffect(() => { void dispatch(bootstrapApp()); }, [dispatch]);
  if (!initialized) return <div className="boot-screen"><BrandMark /><SpinLoading color="primary" />
    <p>{t("client.app.openingRemoteAi")}</p></div>;
  return session ? <AppShell /> : <LoginView />;
}
