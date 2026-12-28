import { useEffect, useState } from 'react';
import { Modal, Spin } from 'antd';
import { uiText } from '../../localization/uiText';
import { isAndroidDevice } from '../../remote-chat/devices';
import { projectKey } from '../../remote-chat/projectComputer';
import { directoryProject } from '../../remote-chat/projectDirectories';
import { useCliGui } from '../../cli-gui/context';
import { remoteProjectChoices } from '../../cli-gui/projectChoices';
import { ChatProjectPicker } from '../../remote-chat/views/ChatProjectPicker';
import type { ChatController, ChatProject } from '../../remote-chat/views/types';
import { canReferenceDevice, type RemoteComputer } from '../computerReferences';
import type { GuiComputer } from './types';

type Props = {
  controller: ChatController; computer: GuiComputer; cwd?: string; close: () => void;
  choose: (folder: ChatProject) => void;
};

function ChooseProject({ controller, computer, close, cwd, choose }: Props) {
  const [projects, setProjects] = useState<ChatProject[]>([]);
  const cli = useCliGui();
  const { tools, directories } = controller.projectClients.forDevice(computer.deviceId);
  useEffect(() => {
    let current = true;
    // Saved folders are optional. The directory browser handles and displays connection failures.
    void tools.projects.list().then(list => { if (current) setProjects(list); }, () => {});
    return () => { current = false; };
  }, [tools]);
  return <ChatProjectPicker title={uiText('client.cliGui.projectChoose', { computer: computer.name })}
    load={directories} mutate={tools.projectBrowser.mutate} cwd={cwd}
    projects={remoteProjectChoices(controller.snapshot(), cli?.state, projects, computer.deviceId)} close={close}
    choose={project => {
      const folder = directoryProject(project.cwd);
      choose({ ...folder, cwd: projectKey(computer.deviceId, folder.cwd) });
      close();
    }} />;
}

/** Only the chosen agent can confirm access to the project. Never substitute its own filesystem. */
export function ProjectComputerPicker(props: Props) {
  const { controller, computer, close } = props;
  const [host, setHost] = useState<RemoteComputer | null>();
  useEffect(() => {
    let active = true;
    void controller.loadRemoteComputers().then(hosts => {
      if (!active) return;
      const match = hosts.find(item => item.deviceId === computer.deviceId);
      setHost(match && !isAndroidDevice(match) && canReferenceDevice(match) ? match : null);
    }, () => { if (active) setHost(null); });
    return () => { active = false; };
  }, [controller, computer.deviceId]);
  if (host?.deviceId === computer.deviceId) return <ChooseProject {...props} computer={host} />;
  return <Modal open centered footer={null} width={400} onCancel={close}
    title={uiText('client.cliGui.projectChoose', { computer: computer.name })}>
    {host === null ? <p role="alert">{uiText('client.cliGui.projectUnavailable')}</p> : <Spin />}
  </Modal>;
}
