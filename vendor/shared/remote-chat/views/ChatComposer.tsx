import { displayError, displayText } from '../../localization/browserClient';
import { flushSync } from 'react-dom';
import { ComposerDictation } from '../../chat/dictation/ComposerDictation';
import { WorkspaceDrawerContext } from '../../chat/workspaceDrawer';
import { useComposerSuggestion } from '../../chat/useComposerSuggestion';
import { ComposerSuggestion } from './ComposerSuggestion';
import { ComposerInput } from './ComposerInput';
import { useComposerAutoFocus } from '../../chat/useComposerAutoFocus';
import { t, useLanguage } from '../../localization/browserClient';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ArrowUp, ChevronDown, Pause, Play, Plus,
  SlidersHorizontal, Square, X } from 'lucide-react';
import { COMPOSER_ACTION_LABELS } from '../composerAction';
import { mobileComposerLabels, MODEL_CATALOG_TIMEOUT } from '../composer';
import { requestSpeedSuffix } from '../requestSpeed';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { isDesktopApp } from '../../platform/localBackend';
import { ComposerAccess, ComposerDesktopStatus } from './ComposerDesktopControls';
import { AgentAccess } from '../../cli-gui/CliModePicker';
import { useCliGui } from '../../cli-gui/context';
import { ComposerModelPicker } from './ComposerModelPicker';
import { ChooseGuiAccount } from '../../conversation/GuiAccountPrompt';
import { ComposerSpeedIndicator } from './ComposerSpeedIndicator';
import { ChatSettings } from './ChatSettings';
import { ModelRefreshButton } from './ModelRefreshButton';
import { ComposerFooter } from './ComposerFooter';
import { DesktopUsageContext } from '../../chat/DesktopUsageContext';
import { useConversationMetrics } from '../client/useConversationMetrics';
import { ComposerGoal } from './ComposerGoal';
import { ChatAttachmentPreviews } from './ChatAttachments';
import { pickChatImages } from './pickChatImages';
import { ChatImageEditor } from './ChatImageEditor';
import { ComposerAttachments } from './ComposerAttachments';
import { ChatQueue } from './ChatQueue';
import { ComposerQuotes } from './ChatQuotes';
import { ComposerAddMenu, ComposerPluginMenu, ChatCommandMenu, type ComposerAddAction } from './ComposerMenus';
import { ComposerProjectFiles } from './ComposerProjectFiles';
import { ComposerConversationMenu } from './ComposerConversationMenu';
import { ComposerFileMenu } from './ComposerFileMenu';
import { ComposerComputerMenu } from './ComposerComputerMenu';
import { ComposerSshMenu } from './ComposerSshMenu';
import { hubServiceIds } from '../../cli-gui/hubSession';
import { useComposerState } from './useComposerState';
import type { ComposerProps } from './composerProps';
import './composer.css';
import './composerDesktop.css';

export function ChatComposer(props: ComposerProps) {
  useLanguage();
  const cli = useCliGui();
  const external = !!cli && cli.state.engine !== 'codex';
  const desktop = useDesktopLayout();
  const sideChat = useContext(WorkspaceDrawerContext)?.openSideChat;
  const usageSnapshot = useContext(DesktopUsageContext);
  const { codexId, contextId, metricsId } = hubServiceIds(cli?.state, props.threadId);
  const metrics = useConversationMetrics(props.readConversationMetrics, metricsId,
    desktop && props.active && props.ready && usageSnapshot.visible);
  const { models, selection, settingsBusy, settingsError, updateSettings, readUsage, tokenUsage, queue,
    uploadProgress, threadId, active, ready, sending, goal, goalBusy, catalog, cwd, loadFiles, loadCatalog } = props;
  const state = useComposerState(props, external);
  const { draft, attachments, menu, busy, compact, action, actionDisabled, mode } = state;
  useComposerAutoFocus({ input: menu.input, active, disabled: !ready || busy });
  // Match the native toolbar: a mode and the model share space with one primary action.
  const mobileMode = !desktop && !!(mode.current || goal);
  const empty = !draft.hasContent && !attachments.items.length && !state.hasQuotes;
  const voiceAction = !desktop && !!props.dictation
    && ((action === 'send' && empty) || (mobileMode && state.dictationBusy));
  const dictation = !mobileMode || voiceAction ? props.dictation : undefined;
  const [settings, setSettings] = useState(false);
  const [adding, setAdding] = useState(false);
  const [projectFiles, setProjectFiles] = useState<'files' | 'photos' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pickerThread = useRef(threadId);
  const dock = useRef<HTMLDivElement>(null);
  const suggestion = useComposerSuggestion({ source: props.suggestions, value: draft.text,
    blocked: !active || !ready || sending || props.running || props.compacting || settingsBusy || busy || state.dictationBusy
      || draft.hasContent || attachments.items.length > 0 || state.hasQuotes || state.readingClipboard
      || state.queueEditor.loading || menu.open || adding || settings || !!projectFiles || !!mode.current,
    fill: text => { draft.setText(text); menu.setSelection({ start: text.length, end: text.length });
      menu.input.current?.focus(); } });
  const editing = draft.images.find(image => image.id === editingId);
  const readCatalog = useCallback(() => loadCatalog(cwd), [loadCatalog, cwd]);
  useEffect(() => { if (!active || busy || !editing) setEditingId(null); }, [active, busy, editing]);
  useEffect(() => { if (!active) { setSettings(false); setAdding(false); setProjectFiles(null); } }, [active]);
  useEffect(() => { setSettings(false); setAdding(false); setProjectFiles(null); }, [threadId, cli?.state.engine]);
  useEffect(() => { setProjectFiles(null); }, [cwd]);
  useEffect(() => { setAdding(false); if (desktop) setSettings(false); }, [desktop]);
  useEffect(() => {
    if (!adding && !menu.open) return;
    const close = (event: PointerEvent) => {
      if (!dock.current?.contains(event.target as Node)) { setAdding(false); menu.close(); }
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape') { setAdding(false); menu.close(); }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', keydown);
    };
  }, [adding, menu.open, menu.close]);
  const chooseAdd = (choice: ComposerAddAction) => {
    setAdding(false);
    if (choice === 'plugins') { menu.openPlugins(); return; }
    if (choice === 'projectFiles' || choice === 'projectPhotos') {
      setProjectFiles(choice === 'projectPhotos' ? 'photos' : 'files'); return;
    }
    pickerThread.current = threadId;
    ({ camera: cameraInput, photos: photoInput, file: fileInput })[choice].current?.click();
  };
  const pickPhotos = (files: File[]) => {
    if (pickerThread.current === threadId) void draft.addImages(remaining => pickChatImages(files, remaining));
  };
  const ActionIcon = { send: ArrowUp, pause: desktop ? Square : Pause, continue: Play }[action];
  const { label, accessibleLabel, symbol } = mobileComposerLabels(models, selection, displayText);
  const closeMenus = () => { menu.close(); setAdding(false); };
  const showSettings = () => { closeMenus(); setSettings(true); };
  const placeholder = props.agentPrompt ?? (desktop || isDesktopApp
    ? t("client.fileReferences.describeATaskFilesConversationsCommandsAndSkills")
    : t("client.fileReferences.filesConversations"));
  return <div className="chat-composer-dock" ref={dock} onKeyDown={event => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === 'Escape') { setAdding(false); menu.close(); }
  }}>
    {props.projectPicker}
    {queue && <ChatQueue {...queue} {...state.queueEditor} editDisabled={state.queueEditor.editDisabled || busy} />}
    <form className={`chat-composer${dictation && !voiceAction ? ' has-dictation' : ''}`
      + `${compact && !desktop && !suggestion.text ? ' is-compact' : ''}`}
      data-file-dragging={state.drop.dragging || undefined}
      onSubmit={event => { event.preventDefault(); void state.submit(); }}>
      <input ref={photoInput} type="file" accept="image/*" multiple hidden aria-label={t("client.chat.choosePhotos")}
        onChange={event => { pickPhotos(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden aria-label={t("client.chat.takePhoto")}
        onChange={event => { pickPhotos(Array.from(event.target.files ?? [])); event.target.value = ''; }} />
      <input ref={fileInput} type="file" multiple hidden aria-label={t("client.cliImport.chooseFile")} onChange={event => {
        if (pickerThread.current === threadId) void attachments.pick(Array.from(event.target.files ?? []));
        event.target.value = '';
      }} />
      {state.error && <p role="alert" className="chat-error">{displayError(state.error)}</p>}
      {!desktop && !settings && settingsError === MODEL_CATALOG_TIMEOUT &&
        <p role="alert" className="chat-error">{displayError(settingsError)}</p>}
      {desktop && settingsError && <p role="alert" className="chat-error">{displayError(settingsError)}
        <ModelRefreshButton ready={ready} refreshModels={props.refreshModels} />
        {settingsError !== MODEL_CATALOG_TIMEOUT && <button type="button" className="chat-button"
          disabled={!ready || !models.length} onClick={() => { void updateSettings(selection); }}>
          {t("client.chat.saveAgain")}</button>}</p>}
      {props.compacting && <p role="status" className="chat-muted">{t("client.chat.compactingContext")}</p>}
      {(draft.picking || attachments.busy || state.readingClipboard || state.drop.reading)
        && <p role="status" className="chat-muted">{t("client.chat.addingAttachments")}</p>}
      {((desktop && adding) || menu.open) && <div className="chat-composer-popover"
        data-devices={!adding && menu.computers || undefined} onKeyDown={event => {
        if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === 'Escape') { setAdding(false); menu.close(); menu.input.current?.focus(); }
      }}>{adding && <ComposerAddMenu busy={busy} choose={chooseAdd}
        openSideChat={desktop && sideChat ? () => { setAdding(false); sideChat(); } : undefined} />}
        {!adding && menu.conversations && props.loadConversations && <ComposerConversationMenu
          key={threadId} input={menu.input} query={menu.query} threadId={codexId} ready={ready && !busy}
          load={props.loadConversations} close={menu.close}
          choose={reference => { if (attachments.add(reference)) menu.consumeTrigger(); }} />}
        {!adding && menu.plugins && <ComposerPluginMenu catalog={catalog} query={menu.query} load={readCatalog}
          input={menu.input} close={menu.close}
          chooseSkill={menu.choose}
          choosePlugin={plugin => { attachments.addPlugin(plugin); menu.consumeTrigger(); }} />}
        {!adding && menu.files && <ComposerFileMenu key={`${threadId}:${cwd}`} input={menu.input}
          query={menu.query} threadId={codexId} cwd={cwd} ready={ready && !busy} load={loadFiles} close={menu.close}
          choose={reference => { if (attachments.add(reference)) menu.consumeTrigger(); }} />}
        {!adding && menu.computers && <ComposerComputerMenu input={menu.input} query={menu.query}
          ready={ready && !busy} load={props.loadComputers} close={menu.close}
          choose={reference => { if (attachments.add(reference)) menu.consumeTrigger(); }} />}
        {!adding && menu.ssh && <ComposerSshMenu key={`${threadId}:${cwd}`} input={menu.input}
          query={menu.query} ready={ready && !busy} profiles={props.sshProfiles} close={menu.close}
          choose={reference => { if (attachments.add(reference)) menu.consumeTrigger(); }} />}
        {!adding && !menu.plugins && !menu.conversations && !menu.files && !menu.ssh && !menu.computers && <ChatCommandMenu
            catalog={catalog} query={menu.query} skillsOnly={menu.skillsOnly} input={menu.input}
            compactReason={props.compactReason} choose={menu.choose}
            compact={external ? undefined : () => { void menu.runCompact(); }}
            goal={props.goals ? () => { menu.consumeTrigger(); mode.enter('goal'); } : undefined}
            plan={props.goals ? () => { menu.consumeTrigger(); mode.enter('plan'); } : undefined}
            planUnavailable={!props.planModeSupported}
            close={menu.close} />}</div>}
      <div className="chat-composer-field" aria-hidden={settings || undefined}
        ref={state.dropTarget} {...state.drop.handlers}>
        <div className="chat-composer-content">
          <ChatAttachmentPreviews images={draft.images} busy={busy} remove={draft.removeImage}
            upload={sending ? uploadProgress : undefined} reconnecting={!ready}
            add={() => { menu.close(); if (!desktop) menu.input.current?.blur(); setAdding(true); }}
            edit={id => { menu.input.current?.blur(); setEditingId(id); }} />
          <ComposerAttachments items={attachments.items} busy={busy} active={active} ready={ready}
            uploadProgress={sending ? uploadProgress : undefined} remove={attachments.remove} />
          <ComposerQuotes disabled={busy} />
          <ComposerSuggestion text={suggestion.text} accept={suggestion.accept} />
          <ComposerInput ref={menu.input} aria-label={t("client.chat.chatMessage")} value={draft.text} maxLength={100_000} rows={1}
            contextScope={`${threadId}:${cwd}`} active={active}
            readOnly={state.queueEditor.loading}
            onFocus={() => { if (!desktop) setAdding(false); }}
            onBeforeInput={suggestion.dismiss} onCompositionStart={suggestion.dismiss}
            onCompositionEnd={suggestion.restore}
            onPaste={event => { suggestion.dismiss(); state.paste(event); }} onChange={event => {
              if (!desktop && !(event.nativeEvent as InputEvent).isComposing
                && mode.handleLineBreak(draft.text, event.target.value)) return;
              if (event.target.value) suggestion.dismiss();
              else suggestion.restore();
              draft.setText(event.target.value);
              menu.setSelection({ start: event.target.selectionStart, end: event.target.selectionEnd });
            }}
            onSelect={event => menu.setSelection({ start: event.currentTarget.selectionStart,
              end: event.currentTarget.selectionEnd })}
            placeholder={!ready ? t('client.chat.connectToSendAMessage') : mode.goal
              ? t('client.chat.describeYourGoal') : mode.plan ? t('client.composer.planPlaceholder') : placeholder}
            onKeyDown={event => {
              if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey
                && !menu.open && suggestion.accept()) { event.preventDefault(); return; }
              if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) suggestion.dismiss();
              state.pasteKeyDown(event);
              if (event.key === 'Escape') { menu.close(); setAdding(false); return; }
              if (event.key !== 'Enter' || event.shiftKey || event.altKey) return;
              if (!desktop && !(event.ctrlKey || event.metaKey)) return;
              if (desktop && action === 'pause') { event.preventDefault(); return; }
              event.preventDefault(); void state.submit();
            }} />
        </div>
        <div className="chat-composer-actions">
          <button type="button" className="chat-composer-add" aria-label={t("client.chat.addContent")} aria-expanded={adding}
            disabled={busy} onPointerDown={event => event.preventDefault()}
            onClick={() => { menu.close(); if (!desktop) menu.input.current?.blur(); setAdding(value => !value); }}>
            {!desktop && adding ? <X size={24} /> : <Plus size={desktop ? 18 : 24} />}</button>
          {desktop && external && <AgentAccess />}
          {desktop && !external && <ComposerAccess key={`${threadId}:${active}`} value={selection.access}
            disabled={settingsBusy} onChange={access => void updateSettings({ access })} beforeOpen={closeMenus} />}
          {props.goals && <ComposerGoal key={`goal:${threadId}:${active}`} mode={mode.current} mobile={!desktop}
            goal={goal} disabled={sending || goalBusy || (!!goal && !ready)} remove={state.removeGoal}
            exit={() => { mode.exit(); menu.input.current?.focus(); }}
            beforeOpen={() => { closeMenus(); menu.input.current?.blur(); }} />}
          <div className="chat-composer-trailing">
            {desktop && <ComposerDesktopStatus key={`status:${threadId}:${contextId}:${cwd}:${active}`}
              props={contextId === threadId ? props : { ...props, threadId: contextId }}
              beforeOpen={closeMenus} metrics={metrics} />}
            {props.chooseAccount && <ChooseGuiAccount onClick={props.chooseAccount} />}
            {desktop && !props.chooseAccount && <ComposerModelPicker key={`model:${threadId}:${cwd}:${active}`}
              models={models} ready={ready} refreshModels={props.refreshModels} selection={selection}
              updateSettings={updateSettings} settingsBusy={settingsBusy} beforeOpen={closeMenus} />}
            {!desktop && !props.chooseAccount && <button type="button" className="chat-model" onPointerDown={event => event.preventDefault()}
              aria-label={t("client.chat.chatSettings", {
                value1: accessibleLabel, value2: requestSpeedSuffix(selection.speed, displayText) })}
              onClick={showSettings}>
              {compact && !symbol && <SlidersHorizontal size={20} />}
              {compact && symbol && <span className="chat-model-symbol">{symbol}</span>}
              {!compact && <><span><bdi>{label}</bdi></span><ComposerSpeedIndicator speed={selection.speed} />
                <ChevronDown size={12} /></>}
            </button>}
            {dictation && <ComposerDictation key={`dictation:${threadId}:${cwd}`} client={dictation}
              buttonClassName={voiceAction ? 'chat-composer-submit' : undefined}
              active={active && ready && !sending && !props.compacting && !settings && !settingsBusy && !goalBusy}
              disabled={!active || !ready || busy || settingsBusy || props.compacting || goalBusy}
              onBusyChange={state.setDictationBusy}
              onText={text => { flushSync(() => draft.appendDictation(text)); menu.input.current?.focus(); }} />}
            {!voiceAction && <button type="submit"
              className="chat-composer-submit" aria-label={displayText(COMPOSER_ACTION_LABELS[action])}
              onPointerDown={event => event.preventDefault()} aria-busy={state.pausing || sending} disabled={actionDisabled}>
              <ActionIcon size={desktop ? 18 : 22}
                fill={action === 'continue' || (desktop && action === 'pause') ? 'currentColor' : 'none'} /></button>}
          </div>
        </div>
      </div>
    </form>
    {!desktop && adding && <div className="chat-attachment-panel">
      <ComposerAddMenu busy={busy} choose={chooseAdd} />
    </div>}
    {!props.agentPrompt && <ComposerFooter desktop={desktop} cliLocked={!!mode.current} cliVersion={props.cliVersion}
      readServiceStatus={props.readServiceStatus} statusActive={active} statusConnected={props.serviceStatusConnected}
      usage={usageSnapshot.usage} metrics={metrics}
      connectionInfo={props.connectionInfo} />}
    {active && !busy && editing && <ChatImageEditor key={editing.id} image={editing}
      save={url => draft.replaceImage(editing, url)} close={() => setEditingId(null)} />}
    {projectFiles && <ComposerProjectFiles imagesOnly={projectFiles === 'photos'} threadId={codexId} cwd={cwd}
      load={loadFiles} close={() => setProjectFiles(null)} choose={file => {
        attachments.add({ kind: 'file', name: file.name, path: file.path }); setProjectFiles(null);
      }} />}
    {!desktop && settings && <ChatSettings models={models} selection={selection} threadId={contextId}
      metricsId={metricsId}
      cwd={cwd} cliLocked={!!props.agentPrompt || sending || props.running || !!mode.current}
      connection={props.connection} hideProfile={!!props.agentPrompt}
      contextSettings={props.contextSettings} readUsage={readUsage} tokenUsage={tokenUsage}
      readConversationMetrics={props.readConversationMetrics}
      saving={settingsBusy} error={settingsError} ready={ready} refreshModels={props.refreshModels}
      updateSettings={updateSettings} onClose={() => setSettings(false)} />}
  </div>;
}
