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
  /** Only a host with a local Agent Hub backend can offer this second level. */
  localAgents?: {
    current?: GuiComputer;
    label?: string;
    title: string;
    hint: string;
    unavailable: string;
    available: (device: GuiComputer) => boolean;
    choose: (device: GuiComputer) => void;
  };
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
