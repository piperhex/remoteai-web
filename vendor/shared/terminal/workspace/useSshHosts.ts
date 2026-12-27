import { useSshHostRegistry } from '../useSshHostRegistry';
import type { TerminalApi } from '../types';
import type { ComputerListRefresh } from '../../remote-chat/ComputerSearchBar';
import type { ChatComputer } from '../../remote-chat/devices';

export interface SshHost {
  deviceId: string;
  name: string;
  api: TerminalApi;
  ready: boolean;
  error?: string;
}
export type ReportSshHost = (id: string, host?: SshHost) => void;

export interface SshHostDirectory {
  devices: ChatComputer[];
  localDeviceId?: string;
  get: (id: string) => SshHost | undefined;
  request: (id: string) => void;
  refresh?: ComputerListRefresh;
}

export const useSshHosts = useSshHostRegistry<SshHost>;
