import { uiText } from "../../localization/uiText";
import type { ChatController, ChatState } from '../../remote-chat/views/types';
import { directoryProject } from '../../remote-chat/projectDirectories';
import { RemoteProjectPicker } from './RemoteProjectPicker';
import { ProjectComputerPicker } from './ProjectComputerPicker';
import { projectKey, projectLocation, PROJECT_PREFIX } from '../../remote-chat/projectComputer';
import { GuiHostPicker } from '../GuiHostPicker';
import { WorkspacePicker } from '../WorkspacePicker';
import { ConversationWorkspaceStatus } from '../ConversationWorkspaceStatus';
import { ProjectBar } from '../ProjectBar';
import { GuiToolbox } from '../GuiToolbox';
import { ProjectBrowserButton } from '../../project-browser/views/ProjectBrowserButton';
import workspaceStyles from '../WorkspacePicker.module.less';
import type { GuiComputerNavigation } from './types';
import { useCliGui } from '../../cli-gui/context';

export function RemoteGuiProject({ state, controller, computers, active }: {
  state: ChatState; controller: ChatController; computers: GuiComputerNavigation; active: boolean;
}) {
  const cli = useCliGui();
  const selected = cli?.state.origin?.id ?? state.selected?.id;
  const key = cli?.state.origin?.cwd ?? state.selected?.cwd ?? state.draftProject?.cwd ?? '';
  const location = projectLocation(key);
  const { cwd, tools } = controller.projectClients.forWorkspace(key);
  const valid = !key.startsWith(PROJECT_PREFIX) || !!location;
  const canChoose = valid && active && state.ready && !selected && !state.sending
    && !state.workspaceBusy && !cli?.state.busy;
  const agent = computers.localAgents?.current ?? computers.current;
  const here = !!location && location.deviceId === computers.localDevice?.deviceId;
  const showComputer = key.startsWith(PROJECT_PREFIX) || (!selected && agent && !computers.phone
    && state.agentProjectsSupported && (cli?.state.engine === 'claude'
      || cli?.state.engine === 'codex' && state.codexProjectsSupported
      || cli?.state.engine === 'gemini' && state.geminiProjectsSupported));
  const choose = (path: string) => {
    if (!path) { void controller.selectProject(null); return; }
    const folder = directoryProject(path);
    controller.chooseDraftProject(location ? { ...folder, cwd: projectKey(location.deviceId, folder.cwd) } : folder);
  };
  return <div className="gui-remote-project">
    <ProjectBar active={active} scope={`${agent?.deviceId}:${selected}:${key}`}
      trailing={<GuiHostPicker navigation={computers} active={active} />}>
      <RemoteProjectPicker key={`${agent?.deviceId}:${selected ?? 'draft'}:${location?.deviceId}`}
        state={state} controller={controller} active={active} deviceId={location?.deviceId}
        workspace={key.startsWith(PROJECT_PREFIX) || cli?.state.origin || cli?.state.selected
          ? { cwd, disabled: !canChoose, choose } : undefined} />
      {showComputer && <ProjectComputerPicker key={agent?.deviceId} navigation={computers} controller={controller}
        location={location} disabled={!canChoose} fixed={!!selected} />}
      {selected && <ConversationWorkspaceStatus key={`${agent?.deviceId}:${key}`} cwd={cwd}
        enabled={active && state.ready && !state.workspaceBusy} request={tools.workspace} />}
      {!selected && <WorkspacePicker key={key} cwd={cwd} disabled={!canChoose}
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
