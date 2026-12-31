import { useEffect, useRef, useState } from 'react';
import { uiText } from "../../localization/uiText";
import { ChatProjectPicker } from '../../remote-chat/views/ChatProjectPicker';
import type { ChatProject, ChatState } from '../../remote-chat/client/types';
import type { ChatController } from '../../remote-chat/client/controller';
import { canSelectProject } from '../../remote-chat/projects';
import { directoryProject } from '../../remote-chat/projectDirectories';
import { useCliGui } from '../../cli-gui/context';
import { desktopProjectChoices } from '../../cli-gui/projectChoices';
import { ProjectFolderPicker } from '../ProjectFolderPicker';
import { GitProjectDialog } from '../../git/project/GitProjectDialog';

export function RemoteProjectPicker({ state, controller, active, pickerActive = active, workspace, deviceId }: {
  state: ChatState; controller: ChatController; active: boolean; deviceId?: string;
  pickerActive?: boolean;
  workspace?: { cwd: string; disabled: boolean; choose: (cwd: string) => void };
}) {
  const [projects, setProjects] = useState<ChatProject[]>([]);
  const [picking, setPicking] = useState(false);
  const [gitProject, setGitProject] = useState(false);
  const [gitBusy, setGitBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(false);
  const pending = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const remote = deviceId ? controller.projectClients.forDevice(deviceId) : undefined;
  const tools = remote?.tools ?? controller.guiTools;
  const cwd = workspace?.cwd ?? state.selected?.cwd ?? state.draftProject?.cwd ?? '';
  const disabled = !active || (workspace ? workspace.disabled : !canSelectProject(state));
  // The workspace can still own the task while the document or transport is suspended.
  const showGit = gitProject && (!disabled || (pickerActive && gitBusy));
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!disabled) return;
    setPicking(false);
    if (!showGit) { setGitProject(false); setGitBusy(false); }
  }, [disabled, showGit]);
  useEffect(() => { setGitProject(false); setGitBusy(false); }, [controller, deviceId, cwd]);
  useEffect(() => { setProjects([]); }, [controller, deviceId, state.projectActionBusy]);
  const load = async () => {
    if (pending.current) return;
    pending.current = true; setLoading(true); setError('');
    try {
      const result = await tools.projects.list();
      if (mounted.current) setProjects(result);
    } catch {
      if (mounted.current) setError(uiText("client.workspaceActions.couldNotLoadProjectsReopenTheMenuToRetry"));
    } finally {
      pending.current = false;
      if (mounted.current) setLoading(false);
    }
  };
  const close = () => { setPicking(false); setGitProject(false); setGitBusy(false); trigger.current?.focus(); };
  const choose = (project: ChatProject) => {
    if (disabled) return;
    close();
    if (workspace) workspace.choose(project.cwd); else void controller.selectProject(project); };
  const cli = useCliGui();
  const known = desktopProjectChoices(state, cli?.state, projects, deviceId);
  return <>
    <ProjectFolderPicker value={cwd} disabled={disabled} triggerRef={trigger}
      ariaLabel={uiText("client.workspaceActions.chooseARemoteProject")} projects={known.map(project => ({ path: project.cwd, name: project.label }))}
      loading={loading} error={error} onOpen={() => void load()}
      onBrowse={() => setPicking(true)} onGit={() => setGitProject(true)}
      onChange={path => choose(directoryProject(path))} onAdd={() => setPicking(true)}
      addLabel={uiText("client.conversation.newProject")}
      onClear={workspace ? () => workspace.choose('')
        : state.selected ? undefined : () => { void controller.selectProject(null); }} />
    {showGit && <GitProjectDialog key={deviceId} cwd={cwd} projects={known}
      connected={state.ready && active} onBusyChange={setGitBusy}
      load={remote?.directories ?? controller.loadProjectDirectories} mutate={tools.projectBrowser.mutate}
      sync={tools.git.sync} close={close} choose={choose} />}
    {picking && !disabled && <ChatProjectPicker cwd={cwd}
      load={remote?.directories ?? controller.loadProjectDirectories}
      mutate={tools.projectBrowser.mutate} projects={known}
      close={close} choose={choose} />}
  </>;
}
