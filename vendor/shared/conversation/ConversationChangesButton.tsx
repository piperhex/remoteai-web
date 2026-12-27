import { useContext, useEffect, useId, useMemo } from "react";
import { FileDiff, PanelRight, PanelRightClose } from "lucide-react";
import { PanelToggleButton } from '../chat/PanelToggleButton';
import { WorkspaceDrawerContext } from '../chat/workspaceDrawer';
import type { Conversation } from "./types";
import { useTurnChangedFiles } from "./useTurnChangedFiles";
import { hasReviewFiles, useDetailsEntry } from "./detailsContext";
import { useDiffText } from "../chat/diffText";
import type { GitClient } from '../remote-chat/gitTypes';
import { turnReview } from './turnReview';

export function ConversationChangesButton({ value, git, cwd = '', threadId }: {
  value?: Pick<Conversation, 'turns'>; git?: GitClient; cwd?: string; threadId?: string;
}) {
  const t = useDiffText();
  const id = useId();
  const turn = value?.turns.at(-1);
  const files = useTurnChangedFiles(turn);
  const title = t("client.chat.fileChanges.049e14");
  const entry = useMemo(() => ({ id, title, files, turnReview: turnReview(turn, threadId),
    workspaceReview: git ? { git, cwd, turns: value?.turns } : undefined }),
  [id, files, title, turn, threadId, git, cwd, value?.turns]);
  const panel = useDetailsEntry(entry);
  const workspace = useContext(WorkspaceDrawerContext);
  const register = panel?.setConversationChanges;
  useEffect(() => { register?.(entry); }, [register, entry]);
  const showingChanges = Boolean(panel?.visible && panel.showingChanges);
  const review = Boolean(git || hasReviewFiles(entry));
  return <>
    {(review || !workspace) && <PanelToggleButton icon={<FileDiff size={16} />} expanded={showingChanges}
      label={t(showingChanges ? 'client.chat.hideFileChanges' : 'client.chat.viewFileChanges')}
      onClick={() => showingChanges ? panel?.close() : panel?.open(entry)} />}
    {workspace && <PanelToggleButton icon={workspace.visible ? <PanelRightClose size={16} /> : <PanelRight size={16} />}
      label={t('client.desktopGuiExtras.sidebarContent')} expanded={workspace.visible} active={workspace.hasOpenTabs}
      onClick={() => workspace.visible ? panel?.close() : workspace.open()} />}
  </>;
}
