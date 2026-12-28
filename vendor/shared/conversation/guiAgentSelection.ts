import { uiText } from '../localization/uiText';
import { isAndroidDevice } from '../remote-chat/devices';
import { projectDeviceId } from '../remote-chat/projectComputer';
import type { GuiComputer, GuiComputerNavigation } from './remote/types';

export function availableAgent(device: GuiComputer) {
  return device.online && !isAndroidDevice(device) && device.capabilities?.includes('remote-command') === true;
}

export function projectUnavailable(project?: GuiComputer | null) {
  return !!project && (!projectDeviceId(project.deviceId) || !availableAgent(project));
}

/** Local is relative to the computer in the first column, including when it is itself remote. */
export function agentSelection(navigation: GuiComputerNavigation, projectId?: string) {
  const { current, localDevice, localAgents, devices } = navigation;
  const agent = localAgents?.current ?? current;
  const local = localDevice?.deviceId;
  const project = projectId ?? (localAgents?.current ? local : agent?.deviceId);
  const host = project === local ? undefined : project;
  const remote = !!agent && agent.deviceId !== project;
  const label = () => {
    if (!remote) return agent?.name;
    if (!host) return uiText('client.localAgent.via', { computer: agent.name });
    return [devices.find(device => device.deviceId === host)?.name || host, agent.name].join(' · ');
  };
  return { host, remote, label: label(), agent: agent?.deviceId === local ? undefined : agent?.deviceId };
}

export function agentReason(project: GuiComputer | null | undefined, device: GuiComputer | null) {
  if (device && !device.online) return uiText('client.chat.offline');
  if (project === undefined || device?.deviceId === project?.deviceId) return;
  if (projectUnavailable(project)) return uiText('client.cliGui.projectRequirements');
  if (device && !availableAgent(device)) return uiText('client.localAgent.unavailable');
}

/** Resolve both IDs against the latest directory, even if a submenu was opened before a refresh. */
export function resolveAgentChoice(directory: { devices: GuiComputer[]; localDevice?: GuiComputer },
  computer: GuiComputer, candidate: GuiComputer | null) {
  const find = (id: string) => directory.devices.find(item => item.deviceId === id && !isAndroidDevice(item));
  const project = find(computer.deviceId);
  const agent = candidate ? find(candidate.deviceId) : directory.localDevice;
  if (!project?.online || !agent?.online || agentReason(project, candidate ? agent : null)) return;
  const direct = project.deviceId === agent.deviceId;
  return { project, agent, request: { agentId: agent.deviceId, project: direct ? null : project } };
}
