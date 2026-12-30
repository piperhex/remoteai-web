import { t, useLanguage } from '../../localization/browserClient';
import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, LoaderCircle, Pin, Plus, RefreshCw, Search } from 'lucide-react';
import { RemoteProjectMenu } from '../client/RemoteProjectMenu';
import type { ChatController, ChatProject, ChatState } from './types';
import { useThreadActions } from '../client/useThreadActions';
import { ChatThreadActions } from './ChatThreadActions';
import { ChatProjectActions } from './ChatProjectActions';
import { ChatProjectHeading } from './ChatProjectHeading';
import { useProjectActions } from '../client/useProjectActions';
import { ChatThreadRow } from './ChatThreadRow';
import { useThreadGroups } from '../client/useThreadGroups';
import { useThreadListScroll } from './useThreadListScroll';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { useChatSearch } from '../../chat/useChatSearch';
import { DesktopSidebarControls } from './DesktopSidebarControls';
import type { GuiFocusMode } from '../../conversation/FocusModeButton';
import { SidebarSearchInput } from '../../chat/SidebarSearchInput';
import { ChatSearchResults } from './ChatSearchResults';
import { useRemoteProjectFolder } from '../../chat/useRemoteProjectFolder';
import { threadPresentation } from '../sidebar';
import { hasProjectPath } from '../../chat/projectPaths';
import { BrowserGroups } from '../../chat/groups/BrowserGroups';
import { GroupHeading } from '../../chat/groups/GroupHeading';
import { remoteSidebarDrag } from '../client/sidebarDrag';
import { CliThreadRow } from '../../cli-gui/CliThreadRow';
import { useCliSidebar } from '../../cli-gui/useCliSidebar';
import { useCliGui } from '../../cli-gui/context';
import { CliListMore } from '../../cli-gui/CliListMore';
import { GroupPageButton } from '../../chat/directory/GroupPageButton';
import { useProjectPages } from '../../chat/directory/useProjectPages';
import { keepProjectVisible, ProjectPreview, ProjectMore,
  useProjectViewport } from '../../chat/directory/ProjectPreview';

interface Props {
  focusMode?: GuiFocusMode;
  sidebarNavigation?: ReactNode;
  state: ChatState; controller: ChatController; newChat: (project?: ChatProject) => void; onClose: () => void;
  openSearch: () => void; profile: ReactNode; accountPicker?: ReactNode;
}

export function ChatThreads(props: Props) {
  useLanguage();
  const desktop = useDesktopLayout();
  return <BrowserGroups grouping={props.state.sidebar.grouping} client={props.controller.groups}
    drag={remoteSidebarDrag(props.state, props.controller)}
    translate={t} ready={props.state.ready} mobile={!desktop}><ChatThreadsContent {...props} /></BrowserGroups>;
}

function ChatThreadsContent({ state, controller, newChat, onClose, openSearch, profile, accountPicker,
  focusMode, sidebarNavigation }: Props) {
  useLanguage();
  const cli = useCliGui();
  const desktop = useDesktopLayout();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searching = desktop && Boolean(query.trim());
  const search = useChatSearch({ controller, query: desktop ? query : '',
    archived: state.archived, ready: state.ready });
  const sidebar = useCliSidebar({ threads: searching ? search.threads : state.threads,
    archived: state.archived, query });
  const pages = useProjectPages({ ready: state.ready && !searching && !state.listRefreshing,
    archived: state.archived, sending: state.sending,
    projects: state.sidebar.projects, load: controller.loadProjects,
    relay: state.mode === 'relay', compact: !desktop });
  const { groups, toggle, toggleCollapse } = useThreadGroups({ ...state,
    threads: sidebar.threads, selected: sidebar.selected ?? state.selected }, sidebar.hasMore, pages.entries);
  const pagination = useThreadListScroll(state, controller, !searching);
  useProjectViewport(pagination.list, pages, groups);
  const ready = state.ready;
  const actions = useThreadActions(state, controller);
  const projectActions = useProjectActions(state, controller);
  const { openProject, projectFolderDialog } = useRemoteProjectFolder({ controller, state, translate: t });
  const renderHeading = (group: typeof groups[number]) => desktop ? <h3 className="chat-grow">
    <button type="button" className="chat-project-toggle" aria-expanded={!group.collapsed}
      aria-label={`${group.collapsed ? t('client.chat.expandProject') : t('client.chat.collapseProject')}：${group.label}`}
      onClick={() => toggleCollapse(group.id)}>
      {group.collapsed ? <ChevronRight size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
      <span className="chat-ellipsis">{group.label}</span>
      {hasProjectPath(state.sidebar.pinnedProjects, group.cwd)
        && <Pin size={12} aria-label={t('client.workspaceActions.pinned')} />}
    </button>
  </h3> : <ChatProjectHeading project={group}
    collapsed={group.collapsed} pinned={hasProjectPath(state.sidebar.pinnedProjects, group.cwd)}
    mobile={!desktop} toggle={() => toggleCollapse(group.id)} openActions={() => projectActions.open(group)} />;
  return <>
    {desktop ? <>
      <DesktopSidebarControls state={state} controller={controller} focusMode={focusMode}
        newChat={() => newChat()} searchOpen={searchOpen}
        toggleSearch={() => { setSearchOpen(!searchOpen); setQuery(''); }}
        refresh={searching ? search.reload : () => void controller.list()}
        refreshing={Boolean(state.listRefreshing || search.loading)}>{sidebarNavigation}</DesktopSidebarControls>
      {searchOpen && <div className="chat-row chat-thread-controls">
        <SidebarSearchInput autoFocus value={query} onChange={setQuery} label={t("client.chat.searchChats")}
          clearLabel={t("client.projectBrowser.clearSearch")} onSubmit={search.reload} />
      </div>}
    </> : <div className="chat-row chat-thread-controls">
      <button type="button" className="chat-search-trigger" aria-label={t("client.chat.searchChats")} onClick={openSearch}>
        <Search size={18} />{t("client.chat.searchChats")}</button>
      <button className="chat-back" type="button" aria-label={t("client.chat.refreshChats")}
        disabled={!ready || state.listRefreshing} onClick={() => void controller.list()}>
        <RefreshCw size={17} className={state.listRefreshing ? 'chat-spinner' : undefined} />
      </button>
    </div>}
    <div ref={pagination.list} className="chat-scroll chat-thread-list"
      aria-busy={searching ? search.loading : state.loading}>
      {searching ? <ChatSearchResults state={{ ...state, selected: sidebar.selected ?? state.selected }}
        search={{ ...search, threads: sidebar.threads }} query={query} select={thread => {
          const session = sidebar.session(thread);
          if (session) cli?.controller.open(session);
          else { cli?.controller.showCodex(); void controller.select(thread); }
          onClose();
        }} /> : <>
      {groups.map(group => ({ ...group, label: group.kind === 'group' || group.cwd
        ? group.label : t(group.id === 'ungrouped' ? 'client.groups.ungrouped' : 'client.chat.recent') })).map((group) =>
        <section className="chat-project-group" aria-label={group.label} key={group.id}
          style={{ paddingInlineStart: Math.min(group.depth, 8) * 14,
            ...(group.kind === 'group' ? { margin: '0 0 4px' } : {}) }}>
          {group.kind === 'group' ? <GroupHeading id={group.id.slice('group:'.length)} label={group.label} icon={group.icon}
            collapsed={group.collapsed} toggle={() => toggleCollapse(group.id)} /> :
          <div className="chat-project-heading">
            {desktop && group.cwd ? <RemoteProjectMenu cwd={group.cwd} label={group.label} state={state}
              chatCount={group.chatCount}
              controller={controller} translate={t} buttonClassName="chat-back" showActionButton={false}>
              {renderHeading(group)}</RemoteProjectMenu>
              : renderHeading(group)}
            {group.cwd && <button type="button" className="chat-back" aria-label={t("client.chat.startAChatIn", { value1: group.label })}
              disabled={state.sending} onClick={() => newChat(group)}><Plus size={18} aria-hidden="true" /></button>}
          </div>}
          <div>
          {group.data.map(thread => {
            const session = sidebar.session(thread);
            if (session) return <CliThreadRow key={thread.id} session={session} web mobile={!desktop}
              onSelect={onClose} />;
            const { cwd } = threadPresentation(thread, state.sidebar);
            return <ChatThreadRow key={thread.id} thread={thread} state={state}
            select={() => { void controller.select(thread); onClose(); }} actions={actions}
            onFork={() => { void controller.forkConversation(thread).then(opened => { if (opened) onClose(); }); }}
            onOpenProject={cwd ? () => openProject(cwd) : undefined} />;
          })}
          {!group.collapsed && <ProjectPreview pages={pages} id={group.id} compact={!desktop} />}
          {group.expanded && !group.collapsed &&
            <ProjectMore className="chat-group-more" pages={pages} id={group.id} />}
          {group.expanded && !group.collapsed && <CliListMore className="chat-group-more" threads={group.data} />}
          {!state.projectDirectory && group.expanded && group.kind === 'group' && !group.collapsed
            && <GroupPageButton className="chat-group-more"
            enabled={state.directorySync && ready} cursor={state.groupCursors?.[group.id.slice(6)]}
            busy={state.groupLoading?.[group.id.slice(6)]}
            load={more => controller.loadGroup(group.id.slice(6), more)} />}
          {group.canToggle && <button type="button" className="chat-group-more" aria-expanded={group.expanded}
            aria-label={`${group.expanded ? t("client.chat.collapse") : t("client.chat.showMore.83ad87")}：${group.label}`}
            onClick={event => {
              if (group.expanded) keepProjectVisible(event.currentTarget);
              toggle(group.id);
              if (!group.expanded) pages.expand(group.id);
              if (!state.projectDirectory && !group.expanded && group.kind === 'group'
                && state.groupCursors?.[group.id.slice(6)] === undefined) {
                void controller.loadGroup(group.id.slice(6));
              }
            }}>
            {group.expanded ? t("client.chat.collapse") : t("client.chat.showMore.83ad87")}</button>}
          </div>
        </section>)}
      {!sidebar.threads.length && !pages.entries.size && <p className="chat-empty chat-muted">
        {ready ? t("client.chat.noChatsYet") : t("client.chat.connectToYourComputerToViewChats")}</p>}
      <div className="chat-thread-pagination">
        {pagination.loadingMore && <span role="status" className="chat-muted chat-row">
          <LoaderCircle size={16} className="chat-spinner" aria-hidden="true" />{t("client.projectBrowser.loading")}</span>}
        {state.cursor && pagination.failed && <button type="button" className="chat-button"
          disabled={!ready || state.loading} onClick={pagination.retry}>{t("client.chat.couldNotLoadSelectToRetry")}</button>}
      </div>
      </>}
    </div>
    {!desktop && <div className="chat-drawer-footer"><button className="chat-new-button" type="button"
      disabled={state.sending} onClick={() => newChat()}><Plus size={20} />{t("client.chat.newChat")}</button>{profile}</div>}
    {accountPicker}
    <ChatThreadActions actions={actions} />
    {projectFolderDialog}
    {!desktop && <ChatProjectActions actions={projectActions} />}
  </>;
}
