import { exampleKeys, type AgentView } from '../../chat/discovery/agentContext';
import { useDiscoveryRequests } from '../../chat/DiscoveryReferences';
import { displayText } from '../../localization/browserClient';
import { TaskRecoveryPrompt } from '../../conversation/recovery/TaskRecoveryPrompt';
import { ComputerUseSetupAlert } from '../../conversation/ComputerUseSetupAlert';
import { GuiAccountMenuRef, GuiAccountNotice, useOpenGuiAccountMenu,
  visibleAccountError } from '../../conversation/GuiAccountPrompt';
import { RemoteGuiAccountsContext } from '../../conversation/remote/RemoteAccountPicker';
import { useGuiAccounts } from '../client/useGuiAccounts';
import { ImageAiContext } from '../../chat/ImageAiContext';
import { ChatUsageContext } from '../ChatUsageContext';
import { ProcessDetailsContext } from '../../chat/DeferredProcessDetails';
import { useVisibleChatUsage } from './useVisibleChatUsage';
import { imageAiSender } from '../client/imageAiSender';
import { prepareImageEdit } from './prepareImageEdit';
import { remotePromptSuggestion } from '../client/promptSuggestion';
import { t, useLanguage } from '../../localization/browserClient';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { remoteFileActions } from '../remoteFileActions';
import { projectDocuments } from '../client/projectDocuments';
import { PanelLeftClose, PanelLeftOpen, Sparkles } from 'lucide-react';
import type { ChatComputer } from '../devices';
import type { ComputerListRefresh } from '../ComputerSearchBar';
import { ChatApproval } from './ChatApproval';
import { ChatComposer } from './ChatComposer';
import { ChatProjectSwitch } from './ChatProjectSwitch';
import type { NativeFileDrop } from './composerProps';
import { useRemoteAgentHub } from '../../cli-gui/useRemoteAgentHub';
import { ChatMessages, type RenderUserMessage } from './ChatMessages';
import { EditableChatMessage } from './EditableChatMessage';
import { MobileUserMessage } from './MobileUserMessage';
import { mobileEditTarget } from '../client/mobileMessageEdit';
import { ChatProcessing } from './ChatProcessing';
import { ChatImageContext } from './ChatImage';
import { ChatFileContext } from './ChatFileLink';
import { ChatAttachmentMetadata } from './ChatAttachmentMetadata';
import { ChatThreads } from './ChatThreads';
import { ChatThreadFilter } from './ChatThreadFilter';
import { ChatListButton } from './ChatListButton';
import { ChatSidebar } from './ChatSidebar';
import { FocusModeButton, type GuiFocusMode } from '../../conversation/FocusModeButton';
import { useDesktopLayout, usePanelVisibility } from '../../layout/useDesktopLayout';
import { ChatDevices } from './ChatDevices';
import { ChatConnectionInfo } from './ChatConnectionInfo';
import { useRemoteCliInstaller } from '../useRemoteCliInstaller';
import { ChatTaskStatus } from './ChatTaskStatus';
import { visibleChatError } from '../chatError';
import { HOST_KEYRING_REQUIRED } from '../connectionErrors';
import { TaskReviewProvider } from '../TaskReviewContext';
import { ChatRetryProvider } from '../ChatRetryProvider';
import { ChatQuotesProvider } from './ChatQuotes';
import { ChatFileReferencesProvider } from '../../chat/ChatFileReferences';
import { draftProject, type WebhookDraft } from '../../webhooks/reference';
import { WebhookDraftContext } from '../../webhooks/useWebhookDraft';
import { ImageAnnotationsProvider } from '../../chat/ImageAnnotations';
import { ChatDetailsWorkspace } from './ChatDetailsWorkspace';
import { SideChatWorkspace } from '../../conversation/sideChat/SideChatWorkspace';
import { MobileSideChatContext } from '../../conversation/sideChat/MobileSideChat';
import { ChatBrowserProvider } from './ChatBrowserProvider';
import { ChatTerminalLayout } from './ChatTerminalLayout';
import { ConversationChangesButton } from '../../conversation/ConversationChangesButton';
import { ChatAsyncQuestions } from './ChatAsyncQuestions';
import { ChatSearch } from './ChatSearch';
import { ChatProfileMenu } from './ChatProfileMenu';
import { ChatDesktopAccountPicker } from './ChatDesktopAccountPicker';
import { useChatCatalog } from './useChatCatalog';
import { compactUnavailableReason } from '../client/composerCommands';
import { threadPresentation } from '../sidebar';
import { useChatDrawerSwipe } from './useChatDrawerSwipe';
import type { ChatController, ChatProject, ChatState } from './types';
import './chat.css';
import { ToolDetailsContext } from '../../chat/DeferredToolDetails';
import { DraftSession } from '../../chat/useScopedDraft';
import { CliGuiProvider, useCliGui } from '../../cli-gui/context';
import { CliPermissions } from '../../cli-gui/CliPermissions';
import { CliInstaller } from '../../cli-gui/CliInstaller';
import { cliErrorText } from '../../cli-gui/errors';
import { RunningConversations } from '../../conversation/RunningConversations';
import { remoteRunningConversations } from '../../conversation/runningConversationEntries';

export interface ConnectedChatProps {
  agent?: AgentView;
  chat: { state: ChatState; controller: ChatController; foreground: boolean };
  device?: ChatComputer; devices: ChatComputer[]; active: boolean;
  scope: string; email: string; chooseDevice: (id: string, phone?: ChatComputer) => void;
  phones?: ChatComputer[]; phone?: ChatComputer;
  chooseLocal?: (phone?: ChatComputer) => void; accountPicker?: ReactNode; headerActions?: ReactNode;
  deviceRefresh?: ComputerListRefresh;
  localSystem?: Pick<ChatComputer, 'platform' | 'ipAddress'>;
  headerConnectionActions?: ReactNode; headerEnd?: ReactNode;
  draggableHeader?: boolean;
  scrollableComposer?: boolean;
  renderSidebar?: (actions: ChatSidebarActions) => ReactNode;
  sidebarNavigation?: ReactNode;
  focusMode?: GuiFocusMode;
  renderUserMessage?: RenderUserMessage;
  renderHistory?: boolean;
  composerHeader?: ReactNode;
  cliVersion?: string | null;
  conversationFooter?: ReactNode;
  desktopDiffs?: boolean;
  readClipboardImages?: () => Promise<File[]>;
  nativeFileDrop?: NativeFileDrop;
  openAccounts?: () => void;
  workspacePage?: { title: string; content: ReactNode; onClose: () => void };
  onWorkspaceChange?: (cwd: string) => void;
  requestedThread?: { requestId: string; threadId: string; draft?: WebhookDraft };
  acceptDownload?: boolean;
  acceptBrowserAnnotation?: boolean;
}

export interface ChatSidebarActions {
  newChat: (project?: ChatProject) => void;
  onClose: () => void;
  openSearch: () => void;
}

/** Conversation UI shared by the web client and the desktop's remote workspace. */
export function ConnectedChat(props: ConnectedChatProps) {
  return <CliGuiProvider key={props.scope} transport={props.chat.controller.cliGui}
    phone={props.phone}
    enabled={!props.agent && props.chat.state.ready && props.active && props.chat.foreground}>
    <DraftSession.Provider value={props.chat.controller.draftScopes}>
      <ConnectedChatContent {...props} />
    </DraftSession.Provider>
  </CliGuiProvider>;
}

function ConnectedChatContent({ agent, chat, device, devices, phones, phone, active, scope, email, chooseDevice,
  chooseLocal, localSystem, accountPicker, headerActions, headerConnectionActions, headerEnd, renderSidebar, composerHeader,
  conversationFooter, renderUserMessage, renderHistory = true, draggableHeader, scrollableComposer,
  readClipboardImages, nativeFileDrop, desktopDiffs, deviceRefresh, cliVersion, openAccounts,
  workspacePage, onWorkspaceChange, acceptDownload, acceptBrowserAnnotation, requestedThread,
  focusMode, sidebarNavigation }: ConnectedChatProps) {
  useLanguage();
  const cli = useCliGui()!;
  const { state, controller, foreground } = chat;
  useDiscoveryRequests(controller.discovery);
  const hub = useRemoteAgentHub(state, controller, agent);
  const { external, runningTurn, thread, cwd, codexActions } = hub;
  const project = controller.projectClients.forWorkspace(cwd);
  const externalProject = external && hub.id && project.deviceId !== undefined
    ? { threadId: hub.id, cwd, send: (text: string) => hub.send({ text, access: state.settings.access }) }
    : undefined;
  const conversationActive = active && !workspacePage;
  const documents = useMemo(() => project.deviceId === undefined ? undefined : projectDocuments(cwd, project.tools),
    [cwd, project.deviceId, project.tools]);
  const fileActions = useMemo(() => remoteFileActions(controller, documents), [controller, documents]);
  const fileThread = (documents ? hub.id : state.selected?.id) ?? null;
  const [drawer, setDrawer] = useState(false);
  const desktop = useDesktopLayout();
  const mobileEdit = desktop ? undefined : mobileEditTarget(state, conversationActive && foreground, hub.cliEditor);
  const [sidebar, setSidebar] = usePanelVisibility('chat-list');
  const [pickingDevice, setPickingDevice] = useState(false);
  const [searching, setSearching] = useState(false);
  const drawerMotion = useChatDrawerSwipe({ enabled: !agent && active && !desktop && !pickingDevice && !searching,
    open: drawer, onOpenChange: setDrawer, onNext: openAccounts });
  const listOpen = desktop ? sidebar : drawerMotion.visible;
  const ListToggleIcon = listOpen ? PanelLeftClose : PanelLeftOpen;
  const closeList = () => { if (desktop) setSidebar(false); else drawerMotion.closeDrawer(); };
  const selectedFromList = () => { workspacePage?.onClose(); if (!desktop) drawerMotion.closeDrawer(); };
  const ready = state.ready;
  const handledRequest = useRef<string>();
  useEffect(() => {
    if (!active || !ready || !requestedThread || handledRequest.current === requestedThread.requestId) return;
    if (requestedThread.draft && (phone || state.sending || cli.state.busy)) return;
    handledRequest.current = requestedThread.requestId;
    cli?.controller.showCodex();
    workspacePage?.onClose();
    setSearching(false);
    setPickingDevice(false);
    setDrawer(false);
    if (state.archived || state.search) void controller.list({ archived: false, search: '' });
    if (requestedThread.draft && !requestedThread.threadId) {
      cli.controller.newConversation(requestedThread.draft.cwd);
      controller.back(draftProject(requestedThread.draft.cwd));
    } else void controller.openRecoveryThread(requestedThread.threadId);
  }, [active, ready, requestedThread, cli, workspacePage, state.archived, state.search, controller,
    phone, state.sending]);
  const hasAccountPicker = !agent && (desktop || Boolean(renderSidebar));
  const accounts = useGuiAccounts(controller.guiAccounts, hasAccountPicker && ready && active && foreground);
  const usageSnapshot = useVisibleChatUsage(controller.readUsage, active && foreground && ready,
    external ? undefined : hub.codexId);
  const accountRequired = hasAccountPicker && ready && accounts.snapshot?.running === true
    && accounts.snapshot.selection.kind === 'none' && !usageSnapshot.concurrent;
  const accountMenu = useOpenGuiAccountMenu(desktop ? () => setSidebar(true) : drawerMotion.openDrawer);
  const installer = useRemoteCliInstaller(controller.guiTools,
    !agent && cliVersion === undefined && desktop && active && foreground && ready);
  const deviceLabel = phone && device ? t('client.phoneChat.via', { phone: phone.name, computer: device.name })
    : device?.name ?? t('client.settings.chooseAComputer');
  const error = state.error === HOST_KEYRING_REQUIRED && device?.name
    ? t('client.keyring.remoteNamed', { name: device.name })
    : visibleAccountError(visibleChatError(state.error, state), accountRequired);
  const connectionInfo = <ChatConnectionInfo state={state} controller={controller}
    device={phone && device ? { ...device, name: deviceLabel } : device}
    active={active && foreground} chooseDevice={() => setPickingDevice(true)} />;
  useEffect(() => { onWorkspaceChange?.(cwd); }, [cwd, onWorkspaceChange]);
  const catalog = useChatCatalog(controller, cwd, ready);
  const running = Boolean(runningTurn);
  const approvals = state.approvals.filter((event) => event.params.threadId === state.selected?.id);
  const newChat = (project?: ChatProject) => {
    if (cli?.state.busy) return;
    cli?.controller.newConversation(project?.cwd);
    if (!state.sending) { controller.back(project); drawerMotion.closeDrawer(); }
  };
  useEffect(() => {
    controller.setViewing(conversationActive && foreground
      && (desktop || !drawerMotion.visible) && !pickingDevice && !searching);
  }, [conversationActive, foreground, desktop, drawerMotion.visible, pickingDevice, searching, controller]);
  useEffect(() => {
    if (!active) { drawerMotion.closeDrawer(); setPickingDevice(false); setSearching(false); }
  }, [active, drawerMotion.closeDrawer]);
  const showDesktopDiffs = !agent && (desktopDiffs ?? desktop);
  const composer = <>
    {!hub.installed && hub.id && <CliInstaller compact />}
    {!!hub.session?.permissions.length && <CliPermissions session={hub.session} busy={!ready || cli.state.busy}
      respond={cli.controller.act} remoteLayout />}
    {!!approvals.length && <div className="chat-approvals chat-scroll">
      {approvals.map((event) => <ChatApproval key={String(event.id)} event={event}
        ready={ready} respond={(reply) => controller.respond(reply)} />)}
    </div>}
    <ChatAsyncQuestions thread={external ? null : state.selected} error={error}
      scope={scope} active={conversationActive && foreground} dictation={controller.dictation}
      paginated={desktop || desktopDiffs}
      disabled={!ready || state.sending || state.settingsBusy || state.selectedArchived || state.queueBusy
        || state.compacting === state.selected?.id} answer={controller.answerAsyncQuestion} />
    {composerHeader}
    <ChatComposer {...hub.composer} agentPrompt={agent && t(exampleKeys[agent.target.module])}
      suggestions={!agent && codexActions
      ? remotePromptSuggestion(state, controller.suggestNextPrompt, { scope }) : undefined}
      annotationMode={!workspacePage ? state.mode : undefined}
      acceptBrowserAnnotation={acceptBrowserAnnotation && !workspacePage}
      downloadAttachmentMode={acceptDownload && !workspacePage && !hub.archived ? state.mode : undefined}
      dictation={controller.dictation}
      cliVersion={cliVersion === undefined ? installer.version : cliVersion}
      readServiceStatus={controller.guiTools.serviceStatus}
      serviceStatusConnected={state.mode === 'direct' || state.mode === 'relay'}
      recoveredEdit={controller.messageEditor.recoveredDrafts.get(hub.id ?? '')}
      consumeRecoveredEdit={() => controller.messageEditor.recoveredDrafts.delete(hub.id ?? '')}
      connectionInfo={!agent && desktop ? connectionInfo : undefined}
      projectPicker={!agent && !composerHeader && <ChatProjectSwitch
        state={state} controller={controller} cli={cli.state}
        active={active && foreground} pickerActive={active && (!desktop || foreground)} workspace={hub.workspace} />}
      readClipboardImages={readClipboardImages} nativeFileDrop={nativeFileDrop}
      connection={{ client: controller.guiAccounts, images: controller.guiTools.settings.images,
        deviceName: deviceLabel,
        chooseDevice: () => setPickingDevice(true) }}
      goals={!agent && codexActions ? controller.goals : undefined}
      goal={!agent && codexActions && state.selected ? state.goals?.[state.selected.id] : null}
      goalBusy={!!state.goalBusy}
      contextSettings={controller.contextSettings} catalog={catalog}
      compactReason={compactUnavailableReason(state)} compacting={!!state.compacting
        && state.compacting === state.selected?.id} compact={controller.compact}
      loadCatalog={controller.loadComposerCatalog} loadFiles={controller.loadProjectFiles}
      loadConversations={controller.searchThreads}
      loadComputers={controller.loadRemoteComputers}
      sshProfiles={controller.guiTools.terminal.ssh.profiles}
      uploadProgress={state.upload}
      readUsage={controller.readUsage} readConversationMetrics={controller.readConversationMetrics}
      chooseAccount={accountRequired && !external ? accountMenu.open : undefined}
      settingsError={visibleAccountError(hub.settingsError, accountRequired)}
      active={conversationActive} />
  </>;
  const profileMenu = !accountPicker && (desktop ? <ChatDesktopAccountPicker client={controller.guiAccounts}
    phones={phones} phone={phone}
    ready={ready} active={active && foreground && !searching} device={device} devices={devices}
    deviceRefresh={deviceRefresh} chooseDevice={chooseDevice} chooseLocal={chooseLocal} />
    : <ChatProfileMenu client={controller.guiAccounts}
    deviceName={deviceLabel} email={email} ready={ready}
    guiTools={controller.guiTools} active={active && foreground && !searching}
    running={state.sending || running || Object.values(state.sidebar.threads).some(thread => thread.running)}
    chooseDevice={() => { drawerMotion.closeDrawer(); setPickingDevice(true); }} />);
  return <ToolDetailsContext.Provider value={{ load: hub.toolDetails,
    active: conversationActive && foreground && ready }}>
    <ProcessDetailsContext.Provider value={{ load: controller.processDetails,
      active: conversationActive && foreground && ready }}>
    <ChatUsageContext.Provider value={external ? { ...usageSnapshot, concurrent: undefined } : usageSnapshot}>
    <ImageAiContext.Provider value={{ enabled: conversationActive && ready && !state.selectedArchived
    && !state.sending && !state.settingsBusy && !state.workspaceBusy && !state.compacting,
    send: imageAiSender({ snapshot: controller.snapshot, send: hub.send }, prepareImageEdit) }}>
    <ChatImageContext.Provider value={{ threadId: hub.id, ready,
      load: hub.imagePreview, save: controller.managedPreviews ? controller.savePreviewImage : undefined }}>
    <ChatAttachmentMetadata controller={controller} ready={ready} threadId={fileThread} files={documents?.files}>
    <ChatFileContext.Provider value={{ threadId: fileThread, ready, client: documents?.client ?? controller.files,
      deviceId: documents?.deviceId ?? phone?.deviceId ?? device?.deviceId,
      load: documents?.load ?? controller.textPreview, actions: fileActions }}>
    <ChatBrowserProvider controller={controller}>
    <ImageAnnotationsProvider shareWithParent={acceptBrowserAnnotation}>
    <ChatDetailsWorkspace standalone={!!agent} readSavedReview={controller.guiTools.git.savedReview}
      selected={hub.id} active={active && !workspacePage} enabled={showDesktopDiffs}>
    {showDesktopDiffs && hub.sideChat && <SideChatWorkspace {...hub.sideChat}
      readClipboardImages={readClipboardImages} nativeFileDrop={nativeFileDrop} />}
    <WebhookDraftContext.Provider value={phone ? undefined : requestedThread?.draft}>
    <ChatFileReferencesProvider>
    <ChatQuotesProvider scope={hub.draftScope ?? hub.id} sending={hub.composer.sending}
    enabled={(conversationActive || !!acceptBrowserAnnotation) && !hub.archived}>
    <ChatTerminalLayout>
    {!agent && <>
    <header className={`chat-header${showDesktopDiffs ? ' workspace-toolbar' : ''}`} data-running-conversations-host
      data-tauri-drag-region={draggableHeader || undefined}>
      {desktop ? <button type="button" className="chat-back"
        aria-label={listOpen ? t("client.chat.collapseChatList") : t("client.chat.openChatList")}
        aria-expanded={listOpen} onClick={() => setSidebar(!sidebar)}>
        <ListToggleIcon size={21} />
      </button> : <ChatListButton client={controller.guiAccounts} active={active && foreground} ready={ready}
        expanded={listOpen} onClick={listOpen ? drawerMotion.closeDrawer : drawerMotion.openDrawer} />}
      {desktop && !listOpen && focusMode && <FocusModeButton {...focusMode} />}
      <div className="chat-grow" data-tauri-drag-region={draggableHeader || undefined}>
        <h2 data-tauri-drag-region={draggableHeader || undefined}>
          {workspacePage?.title ?? (thread
            ? threadPresentation(thread, state.sidebar, displayText).title : t("client.chat.newChat"))}</h2>
        {!desktop && connectionInfo}
        {headerConnectionActions}</div>
      {!cli.state.origin && !workspacePage && state.selected && state.selectedArchived && <button type="button"
        className="chat-button"
        disabled={!ready || running}
        onClick={() => { void controller.archive().then(drawerMotion.openDrawer); }}>
        {t("client.chat.restore")}</button>}
      <MobileSideChatContext.Provider value={desktop ? undefined : hub.sideChat}>
        {headerActions}
      </MobileSideChatContext.Provider>
      {!workspacePage && showDesktopDiffs && <ConversationChangesButton git={project.tools.git}
        cwd={project.cwd} threadId={thread?.id} value={thread?.turns ? { turns: thread.turns } : undefined} />}
      {headerEnd}
      {(desktop || draggableHeader) && <RunningConversations threads={state.threads}
        entries={remoteRunningConversations(state)}
        readAgents={state.runningAgentsSupported ? controller.readRunningAgents : undefined}
        readMetrics={active && foreground && ready && usageSnapshot.visible ? controller.readConversationMetrics : undefined}
        selected={state.selected?.id ?? null} disabled={state.sending || !ready}
        onSelect={id => {
          if (state.archived || state.search) void controller.list({ archived: false, search: '' });
          void controller.openRecoveryThread(id);
        }} onOpen={selectedFromList} />}
    </header>
    {workspacePage && <div className="gui-remote-feature">{workspacePage.content}</div>}
    {(desktop || draggableHeader) && <ComputerUseSetupAlert computerUseSetup={state.computerUseSetup}
      computerUseProgress={state.computerUseProgress} />}
    <TaskRecoveryPrompt client={controller.taskRecovery}
      enabled={active && (desktop || Boolean(draggableHeader)) && ready && state.taskRecoverySupported === true}
      openThread={threadId => {
        cli?.controller.showCodex();
        workspacePage?.onClose();
        void controller.openRecoveryThread(threadId);
      }} /></>}
    <div className="cli-gui-codex-content" data-engine={hub.engine}>
    <div className="chat-scroll chat-notices"><div className="chat-notice-content">
      {!!cli.state.error && <p role="alert" className="chat-error">{cliErrorText(cli.state.error)}</p>}
      {!external && accountRequired && !workspacePage && <div><GuiAccountNotice /></div>}
      <ChatTaskStatus state={external ? undefined : state} error={error} />
      {state.desktopOnly && <p className="chat-muted">
        {t("client.remoteDesktop.theDesktopIsReadyOpenRemoteDesktopAndSignIn")}</p>}
    </div></div>
      {renderHistory && <TaskReviewProvider controller={controller} state={state} externalProject={externalProject}
        active={conversationActive && foreground}>
      <ChatRetryProvider controller={controller} state={state}>
      <ChatMessages thread={state.olderView?.display ?? state.olderView?.thread ?? thread} offline={!ready}
        active={conversationActive && foreground}
        welcome={agent ? <div className="chat-empty">
          <Sparkles size={26} className="chat-empty-glyph" aria-hidden />
          <h2>{t('client.discovery.ask')}</h2>
          <p className="chat-muted">{t(agent.target.readOnly
            ? 'client.workbooks.preview' : 'client.discovery.documentContext')}</p>
        </div> : !hub.installed && !hub.id ? <div className="cli-gui-install-region"><CliInstaller /></div> : undefined}
        hasNewer={Boolean(hub.loadNewer)} loadNewer={hub.loadNewer} showLatest={hub.showLatest}
        scrollPositions={controller.scrollPositions} onHistoryScroll={controller.onHistoryScroll}
        footer={scrollableComposer ? composer : undefined}
        renderUserMessage={agent || (!codexActions && !hub.cliEditor) ? undefined : props => {
          const { item, turn } = props;
          const cliEditor = hub.cliEditor;
          if (renderUserMessage) return renderUserMessage({ ...props, cliEditor });
          if (desktop) return <EditableChatMessage {...props} cliEditor={cliEditor}
            state={state} controller={controller} active={conversationActive && foreground} />;
          return <MobileUserMessage item={item} submit={cliEditor?.submit ?? controller.messageEditor.submit}
            load={hub.toolDetails} target={mobileEdit?.turnId === turn.id && mobileEdit.itemId === item.id
              ? mobileEdit : undefined} />;
        }}
        loading={state.historyLoading || hub.loading && !thread}
        loadingMore={state.historyLoadingMore || hub.loading && !!thread}
        hasMore={state.olderView?.page.hasMore ?? hub.hasOlder}
        loadOlder={async () => { await hub.loadOlder(); }} historyLoad={state.historyLoad}
        processing={runningTurn && <ChatProcessing key={runningTurn.id} turn={runningTurn}
          processing={external ? undefined : state.processing} active={conversationActive && ready} />} />
      </ChatRetryProvider></TaskReviewProvider>}
    {!scrollableComposer && composer}
    </div>
    {conversationFooter}
    </ChatTerminalLayout>
    {!agent && <><RemoteGuiAccountsContext.Provider value={hasAccountPicker ? accounts : null}>
    <GuiAccountMenuRef.Provider value={accountMenu.menu}>
    <ChatSidebar desktop={desktop} open={listOpen} onClose={closeList} customHeading={Boolean(renderSidebar)}
      motion={drawerMotion}
      headingExtra={!desktop && !renderSidebar && <ChatThreadFilter state={state} controller={controller} />}>
      {renderSidebar ? renderSidebar({ newChat, onClose: selectedFromList, openSearch: () => setSearching(true) })
        : <ChatThreads state={state} controller={controller} newChat={newChat} onClose={selectedFromList}
        sidebarNavigation={sidebarNavigation}
        focusMode={focusMode} openSearch={() => setSearching(true)} accountPicker={accountPicker ?? (desktop ? profileMenu : undefined)}
        profile={!desktop && profileMenu} />}
    </ChatSidebar>
    </GuiAccountMenuRef.Provider></RemoteGuiAccountsContext.Provider>
    {searching && <ChatSearch state={state} controller={controller} onClose={() => setSearching(false)}
      select={thread => { cli?.controller.showCodex(); workspacePage?.onClose(); setSearching(false);
        drawerMotion.closeDrawer(); void controller.select(thread); }} />}
    {pickingDevice && <ChatDevices agentHub phones={phones} phone={phone} localSystem={localSystem}
      chooseLocal={chooseLocal} devices={devices} onClose={() => setPickingDevice(false)}
      refresh={deviceRefresh} choose={(id, target) => { chooseDevice(id, target); setPickingDevice(false); }} />}</>}
  </ChatQuotesProvider></ChatFileReferencesProvider></WebhookDraftContext.Provider>
  </ChatDetailsWorkspace></ImageAnnotationsProvider></ChatBrowserProvider>
  </ChatFileContext.Provider></ChatAttachmentMetadata></ChatImageContext.Provider></ImageAiContext.Provider>
  </ChatUsageContext.Provider></ProcessDetailsContext.Provider></ToolDetailsContext.Provider>;
}
