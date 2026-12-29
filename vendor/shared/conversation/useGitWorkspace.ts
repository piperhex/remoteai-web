import { useConversationWorkspace, type WorkspaceOptions } from '../chat/useConversationWorkspace';
import { gitApi } from './gitApi';

export function useGitWorkspace({ cwd, onChange, onBusyChange, request = gitApi.request, enabled = true }:
  Partial<WorkspaceOptions> & { cwd: string }) {
  return useConversationWorkspace({ cwd, onChange, onBusyChange, request, enabled, live: false });
}
