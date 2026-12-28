import { useId, type KeyboardEvent } from 'react';
import { Check, ChevronRight, Laptop } from 'lucide-react';
import { uiText } from '../localization/uiText';
import { ChatDeviceOption } from '../remote-chat/ChatDeviceOption';
import { ComputerIdentity } from '../remote-chat/ComputerIdentity';
import type { DeviceLink } from '../remote-chat/deviceConnections';
import type { ComputerSystem } from '../remote-chat/devices';
import type { GuiComputer } from './remote/types';
import picker from './ProjectPicker.module.less';
import styles from './GuiHostPicker.module.less';

type Props = {
  device: GuiComputer | null;
  localSystem?: ComputerSystem;
  link?: DeviceLink;
  name: string;
  selected: boolean;
  remote: boolean;
  ownAgent?: boolean;
  projectBlocked?: boolean;
  reason?: string;
  choose: (device: GuiComputer | null) => void;
  openAgents?: (device: GuiComputer | null) => void;
};

/** The name and check mark select the computer. Only the separate mode button drills into its agents. */
export function GuiComputerOption({ device, localSystem, link, name, selected, remote, reason, ownAgent,
  choose, openAgents, projectBlocked }: Props) {
  const id = useId();
  const online = !device || device.online;
  const mode = uiText(remote ? 'client.git.remote' : 'client.git.local');
  const expand = online && openAgents ? () => openAgents(device) : undefined;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' || !expand) return;
    event.preventDefault();
    expand();
  };
  const content = <>
    <ComputerIdentity name={name} device={device ?? localSystem} />
    {selected && <Check size={16} aria-hidden="true" />}
    {reason && (!online || !projectBlocked)
      && <small className={openAgents ? styles.offline : styles.agentReason}>{reason}</small>}
    {ownAgent && !reason && <small className={styles.agentReason}>{uiText('client.git.local')}</small>}
  </>;
  const props = {
    id, role: 'menuitemradio', 'aria-checked': selected, className: picker.option,
    disabled: !!reason, onClick: () => choose(device), onKeyDown,
  };
  const row = device
    ? <ChatDeviceOption {...props} device={device} link={link}
        aria-description={reason ?? uiText('client.chat.online')}>{content}</ChatDeviceOption>
    : <button {...props} type="button" aria-description={reason}>
        <Laptop size={24} strokeWidth={1.8} className={styles.local} aria-hidden="true" />
        {content}
      </button>;
  if (!expand) return row;
  return <div className={styles.computer} role="none">
    {row}
    <button type="button" role="menuitem" aria-haspopup="menu" className={styles.mode}
      data-agent-for={device?.deviceId ?? ''} data-remote={remote}
      aria-labelledby={`${id} ${id}-mode`} aria-description={uiText('client.localAgent.choose')}
      onKeyDown={onKeyDown} onClick={expand}>
      <span id={`${id}-mode`}>{mode}</span><ChevronRight size={15} aria-hidden="true" />
    </button>
  </div>;
}
