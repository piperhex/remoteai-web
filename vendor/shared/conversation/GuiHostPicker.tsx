import { uiText } from "../localization/uiText";
import { remoteErrorText } from "../localization/errors";
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Popover, theme, type InputRef } from 'antd';
import { ChevronDown, Laptop, Monitor, Smartphone } from 'lucide-react';
import { ComputerSearchBar } from '../remote-chat/ComputerSearchBar';
import { useDeviceMenu } from '../remote-chat/useDeviceMenu';
import { GuiDeviceOptions } from './GuiDeviceOptions';
import { agentReason, agentSelection } from './guiAgentSelection';
import type { GuiComputerNavigation } from './remote/types';
import projectStyles from './ProjectPicker.module.less';
import styles from './GuiHostPicker.module.less';

export function GuiHostPicker({ navigation, active, projectId }: {
  navigation: GuiComputerNavigation; active: boolean; projectId?: string;
}) {
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);
  const menu = useDeviceMenu(navigation.phones);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<InputRef>(null);
  const list = useRef<HTMLDivElement>(null);
  const currentId = navigation.current?.deviceId;
  const allowLocal = navigation.allowLocal !== false;
  const agents = navigation.localAgents;
  const selection = agentSelection(navigation, projectId);
  const host = selection.label
    ?? uiText(allowLocal ? 'client.git.local' : 'client.settings.chooseAComputer');
  const label = navigation.phone
    ? uiText('client.phoneChat.via', { phone: navigation.phone.name, computer: host }) : host;
  const searchLabel = uiText(navigation.phones?.length && !menu.nested
    ? 'client.phoneChat.search' : 'client.workspaceSettings.searchComputers');
  useEffect(() => { setOpen(false); }, [active, currentId, navigation.phone?.deviceId, agents?.current?.deviceId,
    !!agents]);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const choose = (device: GuiComputerNavigation['current']) => {
    if (!active || agentReason(menu.computer, device)) return;
    close();
    if (menu.target) navigation.choose(device, menu.target);
    else if (menu.computer === null && device) agents?.choose(device);
    else if (menu.computer && navigation.chooseAgent) navigation.chooseAgent(menu.computer, device);
    else if (device && navigation.chooseAgent) navigation.chooseAgent(device, device);
    else navigation.choose(device);
  };
  const panel = <div className={`${projectStyles.panel} ${styles.hostPanel}`} style={{
    '--picker-hover': token.colorFillTertiary, '--picker-muted': token.colorTextSecondary,
    '--picker-active': token.colorPrimaryText,
  } as CSSProperties} onKeyDown={event => {
    if (event.key === 'Escape'
      || (event.key === 'ArrowLeft' && menu.nested && event.target !== search.current?.input)) {
      // With caret browsing on, the browser would move focus again after we restore the parent row.
      event.preventDefault();
      event.stopPropagation();
      if (menu.nested) menu.back();
      else close();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = Array.from(list.current?.querySelectorAll<HTMLButtonElement>(
      'button:not(:disabled):not([data-agent-for])') ?? []);
    const focused = document.activeElement as HTMLButtonElement | null;
    const row = focused?.hasAttribute('data-agent-for') ? focused.previousElementSibling : focused;
    const current = options.indexOf(row as HTMLButtonElement);
    const next = current < 0 && event.key === 'ArrowUp' ? options.length - 1
      : current + (event.key === 'ArrowDown' ? 1 : -1);
    event.preventDefault();
    if (next < 0 || next >= options.length) search.current?.focus();
    else options[next]?.focus();
  }}>
    <GuiDeviceOptions navigation={navigation} menu={menu} list={list} choose={choose} projectId={projectId} />
    {!navigation.authenticated ? <button type="button" className={projectStyles.option}
      onClick={() => { close(); navigation.login(); }}>{uiText("client.workspaceSettings.signInToChooseAnotherComputer")}</button> : <>
      {!menu.nested && !navigation.devices.length && !navigation.phones?.length
        && !navigation.loading && !navigation.error
        && <p className={projectStyles.empty}>{uiText("client.workspaceSettings.openRemoteAiOnAnotherComputerAndSignInTo")}</p>}
    </>}
    {navigation.error && <p className={`${projectStyles.empty} ${styles.error}`} role="alert">{remoteErrorText(navigation.error)}</p>}
    <ComputerSearchBar inputRef={search} query={menu.query} onQueryChange={menu.setQuery}
      searchLabel={searchLabel} refreshLabel={uiText("client.workspaceSettings.refreshComputerList")}
      refresh={navigation.authenticated ? navigation : undefined} />

  </div>;
  return <Popover trigger="click" placement="topRight" arrow={false} open={open && active} content={panel}
    onOpenChange={next => { setOpen(next); if (next) { menu.reset(); navigation.refresh(); } }}
    afterOpenChange={next => { if (next) search.current?.focus(); }}
    styles={{ root: { maxWidth: 400 }, body: { padding: 0, borderRadius: 20, overflow: 'hidden' } }}>
    <button ref={trigger} title={label} type="button" className={`${projectStyles.name} ${styles.trigger}`}
      aria-label={uiText("client.workspaceSettings.switchComputer", { value1: label })} aria-haspopup="menu" aria-expanded={open && active}>
      {navigation.phone ? <Smartphone size={16} className={navigation.phone.online ? styles.online : undefined} />
        : selection.host || !allowLocal
        ? <Monitor size={16} className={navigation.current?.online ? styles.online : undefined} />
        : <Laptop size={16} />}
      <span>{label}</span><ChevronDown size={13} />
    </button>
  </Popover>;
}
