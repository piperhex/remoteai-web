import { uiText } from "../../localization/uiText";
import type { ChatController, ChatState } from '../../remote-chat/views/types';
import { directoryProject } from '../../remote-chat/projectDirectories';
import { RemoteProjectPicker } from './RemoteProjectPicker';
import { AgentProjectRequest } from './AgentProjectRequest';
import { projectKey, projectLocation, PROJECT_PREFIX } from '../../remote-chat/projectComputer';
import { GuiHostPicker } from '../GuiHostPicker';
import { WorkspacePicker } from '../WorkspacePicker';
import { ConversationWorkspaceStatus } from '../ConversationWorkspaceStatus';
import { remoteProjectRunning } from '../projectBranchActivity';
import { ProjectBar } from '../ProjectBar';
import { GuiToolbox } from '../GuiToolbox';
import { ProjectBrowserButton } from '../../project-browser/views/ProjectBrowserButton';
import workspaceStyles from '../WorkspacePicker.module.less';
import type { GuiComputerNavigation } from './types';
import { useCliGui } from '../../cli-gui/context';

export function RemoteGuiProject({ state, controller, computers, active, pickerActive }: {
  state: ChatState; controller: ChatController; computers: GuiComputerNavigation; active: boolean;
  pickerActive?: boolean;
}) {
  const cli = useCliGui();
  const selected = cli?.state.origin?.id ?? state.selected?.id;
  const key = cli?.state.origin?.cwd ?? state.selected?.cwd ?? state.draftProject?.cwd ?? '';
  const location = projectLocation(key);
  const { cwd, tools } = controller.projectClients.forWorkspace(key);
  const valid = !key.startsWith(PROJECT_PREFIX) || !!location;
  const projectRunning = remoteProjectRunning(key, state, cli?.state);
  const canEdit = valid && active && state.ready && !state.sending
    && !state.workspaceBusy && !cli?.state.busy;
  const canChoose = canEdit && !selected;
  const archived = cli?.state.origin?.archived ?? state.selectedArchived;
  const agent = computers.localAgents?.current ?? computers.current;
  const request = computers.agentRequest;
  const here = !!location && location.deviceId === computers.localDevice?.deviceId;
  const choose = (path: string) => {
    if (!path) { void controller.selectProject(null); return; }
    const folder = directoryProject(path);
    controller.chooseDraftProject(location ? { ...folder, cwd: projectKey(location.deviceId, folder.cwd) } : folder);
  };
  return <div className="gui-remote-project">
    {active && !computers.phone && request && request.agentId === agent?.deviceId && computers.finishAgentRequest &&
      <AgentProjectRequest state={state} controller={controller} project={request.project}
        close={computers.finishAgentRequest} workspace={key} />}
    <ProjectBar active={active} scope={`${agent?.deviceId}:${selected}:${key}`}
      trailing={<GuiHostPicker navigation={computers} active={active} projectId={location?.deviceId} />}>
      <RemoteProjectPicker key={`${agent?.deviceId}:${selected ?? 'draft'}:${location?.deviceId}`}
        state={state} controller={controller} active={active} pickerActive={pickerActive} deviceId={location?.deviceId}
        workspace={key.startsWith(PROJECT_PREFIX) || cli?.state.origin || cli?.state.selected
          ? { cwd, disabled: !canChoose, choose } : undefined} />
      {selected && <ConversationWorkspaceStatus key={`${agent?.deviceId}:${key}`} cwd={cwd}
        enabled={valid && active && state.ready} request={tools.workspace} disabled={!canEdit || archived}
        onBusyChange={controller.setWorkspaceBusy} projectRunning={projectRunning} />}
      {!selected && <WorkspacePicker key={key} cwd={cwd} disabled={!canChoose} projectRunning={projectRunning}
        remote={!here} localLabel={uiText(location ? 'client.conversationWorkspace.mainWorktree'
          : 'client.workspaceActions.remoteComputer')} enabled={active && state.ready}
        request={tools.workspace} onBusyChange={controller.setWorkspaceBusy}
        onChange={choose} />}
      <GuiToolbox key={`git:${location?.deviceId}`} trigger="git" active={active}
        connected={state.ready && !state.workspaceBusy} cwd={cwd} git={tools.git} />
      <ProjectBrowserButton key={`files:${location?.deviceId}`} client={tools.projectBrowser} cwd={cwd}
        active={active} connected={state.ready && !state.workspaceBusy}
        className={workspaceStyles.trigger} desktopStyle />
    </ProjectBar>
  </div>;
}
