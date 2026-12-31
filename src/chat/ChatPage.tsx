import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePagePreview } from '../../../../shared/navigation/PageSwipeContext';
import { useAppDispatch } from '../hooks';
import { accountDeviceSelected, pageChanged } from '../store';
import type { AuthSession, RemoteDevice } from '../types';
import { ConnectedChat } from '../../../../shared/remote-chat/views/ConnectedChat';
import type { GuiFocusMode } from '../../../../shared/conversation/FocusModeButton';
import type { SshHost } from '../../../../shared/terminal/workspace/useSshHosts';
import { useSshHostRegistry } from '../../../../shared/terminal/useSshHostRegistry';
import type { MobileSshHost } from '../../../../shared/terminal/useSshDiscovery';
import { remoteTerminalApi } from '../../../../shared/remote-chat/terminalApi';
import { ChatTokenSummary } from './ChatTokenSummary';
import { FilesPage } from '../discovery/FilesPage';
import { PortManagerPage } from '../../../../shared/port-manager/PortManagerPage';
import { remoteAndroidSource } from '../../../../shared/android-display/protocol';
import { useAndroidHost } from '../../../../shared/android-display/useAndroidHost';
import { remotePortSource } from '../../../../shared/port-manager/protocol';
import { SshPage } from '../discovery/SshPage';
import { RetainedView } from '../../../../shared/RetainedView';
import { ChatTools } from './ChatTools';
import { chatPhones, currentPhone, chatStorageId, type ChatComputer } from '../../../../shared/remote-chat/devices';
import type { ChooseDevice } from '../../../../shared/remote-chat/useDeviceMenu';
import { useChatTarget } from '../../../../shared/remote-chat/useChatTarget';
import { ChatConnections, useDeviceConnections, useRemoteDeviceConnection }
  from '../../../../shared/remote-chat/deviceConnections';
import { WebAgent } from './WebAgent';
import { useChat } from './useChat';
import { useReportChatUnread } from '../../../../shared/notifications/useUnreadBadge';
import type { ReportChatUnread } from '../../../../shared/notifications/unreadBadge';
import { useChatViewport } from './useChatViewport';
import { loadLastConnectedDevice, saveLastConnectedDevice } from './lastConnectedDevice';
import { useDownloadConnection } from '../../../../shared/downloads/useDownloadConnection';
import { useRetainedChatDevices } from '../../../../shared/remote-chat/useRetainedChatDevices';
import type { ComputerListRefresh } from '../../../../shared/remote-chat/ComputerSearchBar';
import { useComputerListRefresh } from './useComputerListRefresh';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { useRemoteCliInstaller } from '../../../../shared/remote-chat/useRemoteCliInstaller';
import { useRemoteTerminalLauncher } from '../../../../shared/remote-chat/useRemoteTerminalLauncher';
import { TerminalWorkspaceProvider } from '../../../../shared/terminal/TerminalWorkspaceProvider';
import { RemoteGuiTools } from '../../../../shared/conversation/remote/RemoteGuiTools';
import { RemoteGuiProject } from '../../../../shared/conversation/remote/RemoteGuiProject';
import type { GuiComputerNavigation } from '../../../../shared/conversation/remote/types';
import { resolveAgentChoice } from '../../../../shared/conversation/guiAgentSelection';
import './desktopTools.css';
import { ConversationSync } from './ConversationSync';
import { useCompanionPetEnabled } from '../../../../shared/companionPet/preferences';
import { useBrowserPetShortcut } from '../../../../shared/companionPet/browserShortcut';
import type { PetComputer } from './WebCompanionPet';
import type { OpenInboxThread, WebhookDraft } from '../../../../shared/webhooks/reference';

const AndroidWorkspace = lazy(() => import('../../../../shared/android-display/AndroidWorkspace'));
const DesktopSshPage = lazy(() => import('../discovery/DesktopSshPage'));
const WebCompanionPet = lazy(() => import('./WebCompanionPet'));

interface ThreadRequest { deviceId: string; threadId: string; requestId: string; draft?: WebhookDraft }
type ReportPetComputer = (deviceId: string, computer?: PetComputer) => void;
type WebSshHost = SshHost & MobileSshHost;

interface Props {
  inboxThread?: Omit<ThreadRequest, 'requestId'>;
  phones?: ChatComputer[]; phone?: ChatComputer;
  focusMode: GuiFocusMode;
  reportChatUnread?: ReportChatUnread;
  session: AuthSession; devices: RemoteDevice[]; active: boolean; openAccounts?: () => void;
  tokenSummary: boolean; closeTokenSummary: () => void;
  filesBack?: () => void;
  androidBack?: () => void;
  portsBack?: () => void;
  sshDiscovery?: boolean; closeSshDiscovery?: () => void;
  deviceDesktop?: { deviceId: string; close: () => void };
  acceptDownload?: boolean;
  hideCompanionPet?: boolean;
  acceptBrowserAnnotation?: boolean;
}

export function ChatPage({ session, devices, phones: targets = [], active, openAccounts, deviceDesktop, focusMode, inboxThread,
  tokenSummary, closeTokenSummary, filesBack, portsBack, androidBack, sshDiscovery, closeSshDiscovery,
  acceptDownload, acceptBrowserAnnotation, reportChatUnread, hideCompanionPet }: Props) {
  useLanguage();
  const preview = usePagePreview() === 'chat';
  const dispatch = useAppDispatch();
  const deviceRefresh = useComputerListRefresh();
  const [lastConnectedDeviceId] = useState(() => loadLastConnectedDevice(session));
  // Undefined allows the initial automatic choice. Null keeps a manual disconnect idle.
  const [deviceId, setDeviceId] = useState<string | null>();
  const phones = chatPhones(targets);
  const [selection, setSelection] = useState<ChatComputer>();
  const [agentRequest, setAgentRequest] = useState<GuiComputerNavigation['agentRequest']>();
  // A removed operator must show the existing empty picker until it returns or the user chooses another.
  const fallback = selection || deviceId === null ? undefined
    : devices.find(entry => entry.deviceId === lastConnectedDeviceId && entry.online)
    ?? devices.find(entry => entry.online);
  const device = devices.find(entry => entry.deviceId === deviceId) ?? fallback;
  const phone = device ? currentPhone(phones, selection) : undefined;
  useEffect(() => {
    if (device && deviceId !== device.deviceId) setDeviceId(device.deviceId);
  }, [deviceId, device?.deviceId]);
  useEffect(() => {
    dispatch(accountDeviceSelected(device?.deviceId ?? null));
  }, [dispatch, device?.deviceId]);
  useChatViewport(active);
  const scope = JSON.stringify([session.baseUrl, session.email]);
  const links = useDeviceConnections(scope, devices);
  const desktop = useDesktopLayout();
  const petEnabled = useCompanionPetEnabled();
  useBrowserPetShortcut(desktop && !hideCompanionPet && !deviceDesktop);
  const showPet = petEnabled && desktop && !hideCompanionPet && !deviceDesktop;
  const [petComputers, setPetComputers] = useState<PetComputer[]>([]);
  const [requestedThread, setRequestedThread] = useState<ThreadRequest>();
  const requestId = useRef(0);
  const reportPetComputer = useCallback<ReportPetComputer>((id, computer) => {
    setPetComputers(previous => {
      const others = previous.filter(entry => entry.deviceId !== id);
      if (computer) return [...others, computer];
      return others.length === previous.length ? previous : others;
    });
  }, []);
  const openThread = useCallback<OpenInboxThread>((id, threadId, draft) => {
    setAgentRequest(undefined);
    setSelection(undefined);
    setRequestedThread({ deviceId: id, threadId, draft, requestId: String(++requestId.current) });
    setDeviceId(id);
  }, []);
  useEffect(() => {
    if (inboxThread) openThread(inboxThread.deviceId, inboxThread.threadId, inboxThread.draft);
  }, [inboxThread, openThread]);
  const openPetThread = (id: string, threadId: string) => {
    openThread(id, threadId);
    dispatch(pageChanged('chat'));
  };
  const hosts = useSshHostRegistry<WebSshHost>(scope);
  const android = useAndroidHost({ owner: JSON.stringify([session.baseUrl, session.email.toLowerCase()]),
    devices, active: !!androidBack, allowLocal: false });
  // Display another computer's tools without moving Agent Hub's history, phone or draft to it.
  const visibleId = androidBack ? android.requestedId : device?.deviceId;
  const { chats: retained, release } = useRetainedChatDevices({ scope, devices, selectedId: device?.deviceId,
    requestedId: android.requestedId ?? deviceDesktop?.deviceId ?? hosts.requestedId });
  const chats = device && visibleId ? retained : [...retained, undefined];
  const disconnect = (id: string) => {
    if (id === device?.deviceId) {
      setAgentRequest(undefined);
      setDeviceId(null);
      setSelection(undefined);
      setRequestedThread(undefined);
    }
    if (deviceDesktop?.deviceId === id) deviceDesktop.close();
    release(id);
  };
  const chooseDevice: ChooseDevice = (id, target) => {
    const host = devices.find(entry => entry.deviceId === id);
    if (target && (!host?.online || !phones.some(item => item.deviceId === target.deviceId))) return;
    setAgentRequest(undefined);
    setSelection(target);
    setRequestedThread(undefined);
    setDeviceId(id);
  };
  const chooseAgent: GuiComputerNavigation['chooseAgent'] = (project, agent) => {
    const choice = resolveAgentChoice({ devices }, project, agent);
    if (!choice) return;
    chooseDevice(choice.agent.deviceId);
    setAgentRequest(choice.request);
  };
  return <section className="chat-page" hidden={!active && !preview} aria-label={t("client.chat.codexChat")}>
    <WebAgent session={session} device={device} phone={phone} />
    {showPet && <Suspense fallback={null}><WebCompanionPet computers={petComputers}
      selectedDeviceId={device?.deviceId} open={openPetThread} /></Suspense>}
    {desktop && <RetainedView active={!!sshDiscovery} scope={scope}>
      <Suspense fallback={null}>
        <DesktopSshPage key={scope} active={!!sshDiscovery} scope={scope} defaultHost={hosts.get(device?.deviceId ?? '')}
          directory={{ devices, get: hosts.get, request: hosts.request, refresh: deviceRefresh }} />
      </Suspense>
    </RetainedView>}
    {!desktop && sshDiscovery && <SshPage key={scope} client={hosts.get(device?.deviceId ?? '')?.client}
      directory={{ devices, get: hosts.get, request: hosts.request, visited: hosts.visited, refresh: deviceRefresh }}
      onBack={closeSshDiscovery!} />}
    <ChatConnections.Provider value={links}>
    {chats.map(chatDevice => {
      const selected = chatDevice?.deviceId === device?.deviceId;
      const visible = chatDevice?.deviceId === visibleId;
      return <div className="chat-device-session" hidden={!visible || sshDiscovery}
        key={JSON.stringify([scope, chatDevice?.deviceId])}>
        <WebChat phones={phones} phone={phone} session={session} device={chatDevice} devices={devices}
          selected={selected} reportHost={hosts.report} disconnect={disconnect}
          agentMenu={{ chooseAgent, agentRequest: selected ? agentRequest : undefined,
            finishAgentRequest: () => setAgentRequest(value => value === agentRequest ? undefined : value) }}
          focusMode={focusMode}
          reportChatUnread={reportChatUnread}
          reportPetComputer={showPet ? reportPetComputer : undefined}
          requestedThread={selected && requestedThread?.deviceId === chatDevice?.deviceId ? requestedThread : undefined}
          deviceDesktop={deviceDesktop?.deviceId === chatDevice?.deviceId ? deviceDesktop : undefined}
          acceptBrowserAnnotation={acceptBrowserAnnotation && selected}
          acceptDownload={acceptDownload && selected}
          tokenSummary={tokenSummary && selected} closeTokenSummary={closeTokenSummary}
          filesBack={selected ? filesBack : undefined}
          portsBack={selected ? portsBack : undefined}
          android={visible && androidBack ? { ...android, onBack: androidBack } : undefined}
          sshDiscovery={sshDiscovery && selected} closeSshDiscovery={closeSshDiscovery}
          openAccounts={openAccounts}
          active={active && selected && !androidBack} chooseDevice={chooseDevice} deviceRefresh={deviceRefresh} />
      </div>;
    })}
    </ChatConnections.Provider>
  </section>;
}

function WebChat({ session, device, selected, reportHost, reportPetComputer, requestedThread, disconnect,
  agentMenu, android,
  ...props }: Props & {
  android?: ReturnType<typeof useAndroidHost> & { onBack: () => void };
  disconnect: (id: string) => void;
  device?: RemoteDevice; selected: boolean; chooseDevice: ChooseDevice;
  agentMenu: Pick<GuiComputerNavigation, 'chooseAgent' | 'agentRequest' | 'finishAgentRequest'>;
  reportHost: (id: string, host?: WebSshHost) => void;
  deviceRefresh: ComputerListRefresh;
  reportPetComputer?: ReportPetComputer; requestedThread?: ThreadRequest;
}) {
  const target = useChatTarget(selected && Boolean(device), props.phone, device?.deviceId);
  const { phone } = target;
  const chat = useChat(session, device?.deviceId ?? '', props.active && Boolean(device), target);
  const dispatch = useAppDispatch();
  useReportChatUnread({ deviceId: device?.deviceId ?? '', sidebar: chat.state.sidebar,
    report: props.reportChatUnread });
  const desktop = useDesktopLayout();
  const terminalApi = useMemo(() => remoteTerminalApi(chat.controller.guiTools.terminal), [chat.controller]);
  const id = device?.deviceId ?? '';
  useRemoteDeviceConnection({ hostId: id, mode: chat.state.mode, target,
    disconnect: () => disconnect(id), chooseHost: () => props.chooseDevice(id) });
  useEffect(() => {
    if (!id || !device?.online || !reportPetComputer) return;
    reportPetComputer(id, { deviceId: id, name: device.name, controller: chat.controller });
    return () => reportPetComputer(id);
  }, [reportPetComputer, id, device?.name, device?.online, chat.controller]);
  useEffect(() => {
    reportHost(id, { deviceId: id, name: device?.name ?? '', api: terminalApi, ready: chat.state.ready,
      client: chat.controller.guiTools.terminal, error: chat.state.connectionIssue });
    return () => reportHost(id);
  }, [reportHost, id, device?.name, terminalApi, chat.state.ready, chat.state.connectionIssue]);
  const [workspaceCwd, setWorkspaceCwd] = useState('');
  const { cwd, tools, deviceId: projectId } = chat.controller.projectClients.forWorkspace(workspaceCwd);
  const terminal = useRemoteTerminalLauncher({ client: tools.terminal,
    cwd, connected: chat.state.ready });
  const installer = useRemoteCliInstaller(chat.controller.guiTools,
    desktop && props.active && chat.foreground && chat.state.ready);
  useEffect(() => {
    if (selected && chat.state.ready && device) saveLastConnectedDevice(session, device.deviceId);
  }, [selected, chat.state.ready, device?.deviceId, session.baseUrl, session.email]);
  useDownloadConnection({ session, deviceId: device?.deviceId ?? '', deviceName: device?.name ?? '',
    controller: chat.controller, enabled: selected || desktop, selected });
  const showTool = !!props.filesBack || !!props.sshDiscovery || !!props.portsBack || !!android;
  return <TerminalWorkspaceProvider panel={terminal}>
    {android && <Suspense fallback={null}>
      <AndroidWorkspace key={android.hostId} scope={JSON.stringify([session.baseUrl, session.email, android.hostId])}
        hostId={android.hostId} hostName={android.device?.name}
        source={remoteAndroidSource(android.device, chat.state, chat.controller.guiTools.android)}
        computers={props.devices} chooseComputer={android.chooseComputer} refreshHosts={props.deviceRefresh}
        windows={{ openMain: () => { android.restore(); dispatch(pageChanged('android-display')); } }}
        onBack={android.onBack} />
    </Suspense>}
    {props.portsBack && <PortManagerPage mobile={!desktop} devices={props.devices} deviceName={device?.name}
      source={remotePortSource(device, chat.state, chat.controller.guiTools.ports)}
      chooseDevice={props.chooseDevice} deviceRefresh={props.deviceRefresh} onBack={props.portsBack} />}
    <RetainedView active={!!props.filesBack}>
      <FilesPage device={device} devices={props.devices} chooseDevice={props.chooseDevice}
        client={chat.controller.guiTools.projectBrowser} onReferenced={() => dispatch(pageChanged('chat'))}
        ready={!!device?.online && chat.state.ready} load={chat.controller.loadProjectDirectories}
        onBack={() => props.filesBack?.()} />
    </RetainedView>
    {props.tokenSummary && <ChatTokenSummary read={chat.controller.readTokenSummary} ready={chat.state.ready}
      scope={JSON.stringify([session.baseUrl, session.email, device?.deviceId ?? ''])}
      deviceName={device?.name} onClose={props.closeTokenSummary} />}
    <div hidden={showTool} style={{ display: showTool ? 'none' : 'contents' }}>
    <ConnectedChat {...props} phone={phone} requestedThread={requestedThread}
    renderHistory={selected} active={props.active && !showTool}
    chat={chat} device={device} email={session.email}
    cliVersion={installer.version}
    onWorkspaceChange={setWorkspaceCwd}
    composerHeader={desktop && <RemoteGuiProject state={chat.state} controller={chat.controller}
      active={props.active && !showTool && chat.foreground} pickerActive={props.active && !showTool}
      computers={{ ...props.deviceRefresh, ...agentMenu, allowLocal: false,
        current: device ?? null, devices: props.devices, phones: props.phones, phone,
        authenticated: true, login: () => {},
        choose: (selected, target) => { if (selected) props.chooseDevice(selected.deviceId, target); } }} />}
    sidebarNavigation={desktop && device && <ConversationSync session={session} devices={props.devices}
      deviceId={device.deviceId} active={props.active && chat.foreground}
      onSynced={() => { void chat.controller.list(); }} />}
    headerActions={<div className="chat-header-tools">
      <ChatTools key={projectId ?? id} client={tools} active={props.active} terminal={terminal}
        closeDeviceDesktop={props.deviceDesktop?.close}
        desktopActions={<RemoteGuiTools controller={chat.controller} state={chat.state}
          installer={installer} active={props.active} />}
        connected={chat.state.ready} deviceName={projectId === undefined ? device?.name
          : props.devices.find(item => item.deviceId === projectId)?.name}
        cwd={cwd} />
    </div>}
    scope={chatStorageId(JSON.stringify([session.baseUrl, session.email, device?.deviceId ?? '']), phone)} />
    </div>
  </TerminalWorkspaceProvider>;
}
