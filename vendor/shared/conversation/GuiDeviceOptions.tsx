import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Check, ChevronLeft, ChevronRight, Laptop } from 'lucide-react';
import { ChatDeviceOption } from '../remote-chat/ChatDeviceOption';
import { uiText } from '../localization/uiText';
import { ComputerIdentity } from '../remote-chat/ComputerIdentity';
import { computerDetails } from '../remote-chat/devices';
import { useDeviceMenuItems, type DeviceMenu } from '../remote-chat/useDeviceMenu';
import type { DeviceLink } from '../remote-chat/deviceConnections';
import type { GuiComputer, GuiComputerNavigation } from './remote/types';
import { GuiComputerOption } from './GuiComputerOption';
import { agentReason, agentSelection, projectUnavailable } from './guiAgentSelection';
import accountStyles from './ProxyAccountPicker.module.less';
import picker from './ProjectPicker.module.less';
import styles from './GuiHostPicker.module.less';

type Props = {
  menu: DeviceMenu; navigation: GuiComputerNavigation; busy?: boolean; account?: boolean;
  choose: (device: GuiComputerNavigation['current']) => void; list: RefObject<HTMLDivElement>;
  projectId?: string;
};

function useLevelFocus({ menu, list }: Props) {
  const previous = useRef<string>();
  const back = useRef<HTMLButtonElement>(null);
  const level = menu.computer !== undefined ? 'agent:' + (menu.computer?.deviceId ?? '')
    : menu.target && 'phone:' + menu.target.deviceId;
  useLayoutEffect(() => {
    const panel = list.current;
    if (!panel) return;
    panel.scrollTop = 0;
    if (previous.current === level) return;
    const parents = panel.querySelectorAll<HTMLButtonElement>('[data-agent-for], [data-phone-id]');
    const next = level ? panel.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? back.current
      : Array.from(parents).find(button => previous.current === (button.dataset.phoneId
        ? 'phone:' + button.dataset.phoneId : 'agent:' + button.dataset.agentFor));
    previous.current = level;
    next?.focus();
  }, [level, menu.keyword, list]);
  return back;
}

type Row = { device: GuiComputer | null; link?: DeviceLink; isPhone?: boolean };

function useRows({ navigation, menu, account }: Props) {
  const local = uiText(account || menu.computer !== undefined ? 'client.composer.thisComputer' : 'client.git.local');
  const rows: Row[] = useDeviceMenuItems(menu.phones, navigation.devices.filter(menu.matches), true);
  if (navigation.allowLocal !== false && local.toLocaleLowerCase().includes(menu.keyword)) {
    rows.unshift({ device: null });
  }
  // In the second level, "local" always means the project computer, wherever the menu was opened.
  if (menu.computer) {
    const own = rows.findIndex(({ device }) => device?.deviceId === menu.computer?.deviceId);
    if (own > 0) rows.unshift(...rows.splice(own, 1));
  }
  return { rows, local };
}

function AccountOption({ device, link, name, selected, navigation, busy, choose }: Row & Props & {
  name: string; selected: boolean;
}) {
  const option = accountStyles.deviceOption;
  if (!device) return <button type="button" className={option} disabled={busy} aria-pressed={selected}
    onClick={() => choose(null)}>
    <Laptop size={24} strokeWidth={1.8} className={styles.local} />
    <ComputerIdentity name={name} device={navigation.localSystem} />
    {selected && <Check size={16} />}
  </button>;
  const status = uiText(device.online ? 'client.chat.online' : 'client.chat.offline');
  return <ChatDeviceOption device={device} link={link} aria-pressed={selected}
    aria-description={status} disabled={busy || !device.online} className={option} onClick={() => choose(device)}>
    <span><span className={accountStyles.deviceName}>{device.name}</span>
      <small>{[computerDetails(device), status].filter(Boolean).join(' · ')}</small></span>
    {selected && <Check size={16} />}
  </ChatDeviceOption>;
}

function PhoneOption({ device, link, account, busy, menu, navigation }: Props & Row & { device: GuiComputer }) {
  return <ChatDeviceOption device={device} link={link} data-phone-id={device.deviceId}
    role={account ? undefined : 'menuitem'} aria-haspopup="menu"
    aria-label={uiText('client.phoneChat.choose', { phone: device.name })}
    aria-description={uiText(device.online ? 'client.chat.online' : 'client.chat.offline')}
    disabled={busy} className={account ? accountStyles.deviceOption : picker.option} onClick={() => menu.open(device)}>
    <ComputerIdentity name={device.name} device={device} />
    {!device.online && <small>{uiText('client.chat.offline')}</small>}
    {device.deviceId === navigation.phone?.deviceId && <Check size={16} />}
    <ChevronRight size={15} />
  </ChatDeviceOption>;
}

function selectedComputer({ menu, navigation, account }: Props, selection: ReturnType<typeof agentSelection>) {
  if (menu.computer !== undefined) {
    const id = menu.computer?.deviceId;
    return !navigation.phone && id === selection.host ? selection.agent : id;
  }
  if (menu.target?.deviceId !== navigation.phone?.deviceId) return null;
  return account || menu.target ? navigation.current?.deviceId : selection.host;
}

function levelTitle({ menu, account }: Props) {
  if (menu.computer !== undefined) return uiText('client.localAgent.choose');
  if (menu.target) return uiText('client.phoneChat.host');
  return uiText(account ? 'client.workspaceSettings.devices' : 'client.workspaceSettings.computers');
}

export function GuiDeviceOptions(props: Props) {
  const { menu, navigation, account, choose, list, projectId } = props;
  const { target, nested, computer } = menu;
  const project = computer && (navigation.devices.find(item => item.deviceId === computer.deviceId)
    ?? { ...computer, online: false });
  const { rows, local } = useRows(props);
  const option = account ? accountStyles.deviceOption : picker.option;
  const List = account ? 'section' : 'div';
  const selection = agentSelection(navigation, projectId);
  const selectedId = selectedComputer(props, selection);
  const blocked = projectUnavailable(project);
  const title = levelTitle(props);
  const back = useLevelFocus(props);
  return <>
    {nested && <div className={styles.level}>
      <button ref={back} className={option} type="button" aria-label={uiText('client.mobile.back')} onClick={menu.back}>
        <ChevronLeft size={16} /><strong>{title}</strong>
      </button>
      <p>{target ? uiText('client.phoneChat.hint', { phone: target.name })
        : project ? uiText('client.cliGui.projectOn', { computer: project.name })
        : uiText('client.localAgent.hint')}</p>
      {blocked && <p>{uiText('client.cliGui.projectRequirements')}</p>}
    </div>}
    <List ref={list} role={account ? undefined : 'menu'} aria-label={title} aria-busy={navigation.loading}
      className={account ? accountStyles.deviceList : `${picker.list} ${styles.list}`}>
      {rows.map(({ device, isPhone, link }) => {
        const key = device?.deviceId ?? '';
        if (isPhone && device) return <PhoneOption key={key} {...props} device={device} link={link} />;
        const name = device?.name ?? local;
        const selected = device?.deviceId === selectedId;
        if (account) return <AccountOption key={key} {...props} device={device} link={link}
          name={name} selected={selected} />;
        const expand = !nested && navigation.authenticated
          && (device ? navigation.chooseAgent : navigation.localAgents);
        return <GuiComputerOption key={key} device={device} link={link} localSystem={navigation.localSystem}
          name={name} selected={selected} remote={selected && selection.remote} choose={choose}
          reason={agentReason(project, device)} projectBlocked={blocked}
          ownAgent={project !== undefined && device?.deviceId === project?.deviceId}
          openAgents={expand ? menu.openAgents : undefined} />;
      })}
      {target && navigation.allowLocal === false && !navigation.devices.some(item => item.online)
        ? <p className={styles.hint}>{uiText('client.phoneChat.noHost')}</p>
        : !rows.length && !account && <p className={picker.empty}>{uiText(navigation.phones?.length && !nested
            ? 'client.wifiDebug.empty' : 'client.workspaceSettings.noMatchingComputers')}</p>}
    </List>
  </>;
}
