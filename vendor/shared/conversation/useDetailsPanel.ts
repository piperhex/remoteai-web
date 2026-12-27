import { uiText } from "../localization/uiText";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hasReviewFiles, hasReviewPath, type DiffPanelEntry } from "./detailsContext";
import { usePreviewHistory } from "../file-preview/workspace/usePreviewHistory";
import type { WorkspaceTabs } from "../chat/workspaceDrawer";
import { useManagedBrowserTabs } from '../file-preview/workspace/useManagedBrowserTabs';

const EMPTY_CHANGES: DiffPanelEntry = { id: "conversation-changes", get title() { return uiText("client.chat.fileChanges.049e14"); }, files: [] };

export function useDetailsPanel({ selected, enabled, active, remoteFiles = false, drawer }: {
  selected: string | null; enabled: boolean; active: boolean; remoteFiles?: boolean; drawer: WorkspaceTabs;
}) {
  const [entry, setEntry] = useState<DiffPanelEntry | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [viewId, setViewId] = useState(0);
  const [hasConversationChanges, setHasConversationChanges] = useState(false);
  const [canReviewWorkspace, setCanReviewWorkspace] = useState(false);
  const changes = useRef(EMPTY_CHANGES);
  const rememberOpener = drawer.rememberOpener;
  const openTab = drawer.open;
  const hide = drawer.hide;
  const showingChanges = drawer.selected === "changes";
  const previousTab = useRef(drawer.selected);
  const reveal = useCallback((diff: boolean) => {
    openTab(diff ? "changes" : "preview");
    if (diff) setViewId(value => value + 1);
  }, [openTab]);
  const revealPreview = useCallback(() => reveal(false), [reveal]);
  const { preview, websites, navigation, hasFileHistory, openFile, openRemoteFile, openWebsite, openBrowser,
    openManagedWebsite, openResource, cancel, reset }
    = usePreviewHistory({
    onOpen: rememberOpener, onNavigate: revealPreview,
  });
  const closeManagedWebsite = useCallback((id: string) => {
    if (websites.tabs.length === 1 && websites.tabs[0].id === id) hide();
    websites.remove(id);
  }, [websites.tabs, websites.remove, hide]);
  useManagedBrowserTabs({ threadId: selected, active: enabled && active,
    open: openManagedWebsite, close: closeManagedWebsite });
  const visible = drawer.visible && enabled
    && Boolean((showingChanges && (entry?.turnReview || entry?.workspaceReview || entry?.files.length)) || (drawer.selected === "preview" && preview));
  const open = useCallback((next: DiffPanelEntry) => {
    cancel(); rememberOpener();
    const workspace = changes.current.workspaceReview;
    const sameThread = next.turnReview?.threadId === changes.current.turnReview?.threadId;
    setEntry(next.turnReview && !next.workspaceReview && sameThread && workspace
      ? { ...next, workspaceReview: { ...workspace, cwd: next.turnReview.cwd ?? '' }, initialReview: 'turn' } : next);
    reveal(true);
  }, [cancel, rememberOpener, reveal]);
  const update = useCallback((next: DiffPanelEntry) => {
    setEntry(current => current?.id === next.id ? { ...current, ...next,
      filePath: hasReviewPath(next, current.filePath) ? current.filePath : undefined } : current);
  }, []);
  const setConversationChanges = useCallback((next: DiffPanelEntry) => {
    changes.current = next;
    // A Git service makes review available but does not itself constitute an open changes tab.
    setCanReviewWorkspace(Boolean(next.workspaceReview));
    setHasConversationChanges(hasReviewFiles(next));
  }, []);
  const close = useCallback(() => {
    cancel(); hide();
  }, [cancel, hide]);
  useEffect(() => {
    if (previousTab.current !== drawer.selected && drawer.selected !== "preview") cancel();
    previousTab.current = drawer.selected;
  }, [drawer.selected, cancel]);
  useLayoutEffect(() => {
    reset(); setEntry(null); setExpanded(false);
    return cancel;
  }, [selected, enabled, reset, cancel]);
  const context = useMemo(() => ({ open, update, close, openFile, openWebsite, openResource, setConversationChanges,
    openRemoteFile: remoteFiles ? openRemoteFile : undefined, visible, showingChanges }),
  [open, update, close, openFile, openRemoteFile, remoteFiles, openWebsite, openResource, setConversationChanges,
    visible, showingChanges]);
  return { context, entry, preview, websites, navigation, hasFileHistory, openBrowser, hasConversationChanges,
    canReviewWorkspace, showingChanges, visible, viewId, expanded, setExpanded,
    showChanges: () => { if (!hasReviewFiles(entry)) setEntry(changes.current); cancel(); openTab("changes"); },
    showPreview: () => { cancel(); openTab("preview"); } };
}
