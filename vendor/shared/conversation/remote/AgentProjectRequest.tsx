import { useEffect } from 'react';
import { Modal } from 'antd';
import { useCliGui } from '../../cli-gui/context';
import { uiText } from '../../localization/uiText';
import { projectDeviceId, projectLocation, PROJECT_PREFIX } from '../../remote-chat/projectComputer';
import { canSelectProject } from '../../remote-chat/projects';
import type { ChatController, ChatState } from '../../remote-chat/views/types';
import type { GuiComputer } from './types';
import { ProjectComputerPicker } from './ProjectComputerPicker';

interface Props {
  controller: ChatController;
  state: ChatState;
  project: GuiComputer | null;
  workspace: string;
  close: () => void;
}

export function AgentProjectRequest({ state, controller, project, workspace, close }: Props) {
  const cli = useCliGui();
  const selected = cli?.state.origin?.id ?? state.selected?.id;
  const busy = !state.ready || state.sending || state.workspaceBusy || cli?.state.busy
    || (!selected && !canSelectProject(state));
  const engine = cli?.state.engine;
  const supported = state.agentProjectsSupported && (engine === 'claude'
    || engine === 'codex' && state.codexProjectsSupported || engine === 'gemini' && state.geminiProjectsSupported);
  const location = projectLocation(workspace);
  useEffect(() => {
    if (busy || project) return;
    // A direct click always selects that PC's own agent. Leave a bound conversation intact in history.
    if (workspace.startsWith(PROJECT_PREFIX)) {
      if (selected) {
        cli?.controller.newConversation();
        controller.back();
      } else void controller.selectProject(null);
    }
    close();
  }, [busy, project, workspace, selected, controller, cli?.controller, close]);
  if (!project || busy) return null;
  if (!supported || !projectDeviceId(project.deviceId)) {
    return <Modal open centered footer={null} width={400} onCancel={close}
      title={uiText('client.cliGui.projectChoose', { computer: project.name })}>
      <p role="alert">{uiText(supported ? 'client.cliGui.projectUnavailable' : 'client.localAgent.upgrade')}</p>
    </Modal>;
  }
  return <ProjectComputerPicker key={project.deviceId} controller={controller} computer={project} close={close}
    cwd={project.deviceId === location?.deviceId ? location.cwd : undefined} choose={folder => {
      if (selected) {
        cli?.controller.newConversation(folder.cwd);
        controller.back(folder);
      } else controller.chooseDraftProject(folder);
    }} />;
}
