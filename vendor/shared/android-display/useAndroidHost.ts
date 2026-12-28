import { useState } from 'react';
import type { ChatComputer } from '../remote-chat/devices';
import { recall, save } from './model';

interface Options {
  owner: string;
  devices: ChatComputer[];
  active: boolean;
  allowLocal: boolean;
}

function readHost(key: string) {
  return { key, id: recall(key) || undefined };
}

/** Keep the chosen ID even while the directory is loading or the machine is offline. */
export function useAndroidHost({ owner, devices, active, allowLocal }: Options) {
  const key = 'host.' + owner;
  const [stored, setStored] = useState(() => readHost(key));
  const selection = stored.key === key ? stored : readHost(key);
  const hostId = selection.id ?? (active && !allowLocal ? devices.find(device => device.online)?.deviceId : undefined);
  if (selection !== stored || hostId !== selection.id) setStored({ key, id: hostId });

  const device = devices.find(item => item.deviceId === hostId);
  const choose = (id?: string) => {
    save(key, id ?? '');
    setStored(previous => previous.key === key ? { key, id } : previous);
  };
  return {
    hostId, device,
    requestedId: active && device?.online ? hostId : undefined,
    chooseComputer: (id: string) => {
      if (devices.some(item => item.deviceId === id && item.online)) choose(id);
    },
    chooseLocal: allowLocal ? () => choose() : undefined,
    // A detached tab can return after the main window has switched computers or pages.
    restore: () => choose(hostId),
  };
}
