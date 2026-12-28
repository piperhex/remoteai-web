export type { ChatComputer as GuiComputer } from '../../remote-chat/devices';
import type { ChatComputer as GuiComputer, ComputerSystem } from '../../remote-chat/devices';
export interface GuiCloudIdentity { baseUrl: string; userId: string }
export interface GuiDeviceDirectory {
  identity: GuiCloudIdentity | null;
  currentDeviceId: string;
  currentDeviceName?: string | null;
  currentDevicePlatform?: string;
  currentDeviceIpAddress?: string | null;
  devices: GuiComputer[];
  phones?: GuiComputer[];
}
export interface GuiComputerNavigation {
  allowLocal?: boolean;
  /** Only a local Agent Hub backend can make a Remote Command selection for this PC. */
  localAgents?: {
    current?: GuiComputer;
    // Older desktop hosts supply these fields directly. The shared menu now derives them for every host.
    label?: string;
    title?: string;
    hint?: string;
    unavailable?: string;
    available?: (device: GuiComputer) => boolean;
    choose: (device: GuiComputer) => void;
  };
  /** A single explicit menu choice, consumed by the destination workspace after it connects. */
  agentRequest?: { agentId: string; project: GuiComputer | null };
  finishAgentRequest?: () => void;
  chooseAgent?: (project: GuiComputer, agent: GuiComputer | null) => void;
  localSystem?: ComputerSystem;
  localDevice?: GuiComputer;
  current: GuiComputer | null;
  phone?: GuiComputer;
  phones?: GuiComputer[];
  devices: GuiComputer[];
  authenticated: boolean;
  loading: boolean;
  error: string;
  refresh: () => void;
  choose: (device: GuiComputer | null, phone?: GuiComputer) => void;
  login: () => void;
}
