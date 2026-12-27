import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Popover, theme, type InputRef } from 'antd';
import { Check, ChevronDown, FolderGit2, Laptop, Monitor } from 'lucide-react';
import { uiText } from '../../localization/uiText';
import { ComputerIdentity } from '../../remote-chat/ComputerIdentity';
import { ComputerSearchBar } from '../../remote-chat/ComputerSearchBar';
import { isAndroidDevice } from '../../remote-chat/devices';
import { projectDeviceId, projectKey, type ProjectLocation } from '../../remote-chat/projectComputer';
import { directoryProject } from '../../remote-chat/projectDirectories';
import { ChatProjectPicker } from '../../remote-chat/views/ChatProjectPicker';
import type { ChatController, ChatProject } from '../../remote-chat/views/types';
import { canReferenceDevice, computerCandidates, type RemoteComputer } from '../computerReferences';
import type { GuiComputerNavigation } from './types';
import picker from '../ProjectPicker.module.less';
import styles from '../GuiHostPicker.module.less';

type Props = {
  controller: ChatController; navigation: GuiComputerNavigation; location?: ProjectLocation;
  disabled: boolean; fixed: boolean;
};

function ChooseProject({ controller, computer, close, cwd }: {
  controller: ChatController; computer: RemoteComputer; close: () => void; cwd?: string;
}) {
  const [projects, setProjects] = useState<ChatProject[]>([]);
  const { tools, directories } = controller.projectClients.forDevice(computer.deviceId);
  useEffect(() => {
    let current = true;
    // Saved folders are optional. The directory browser handles and displays connection failures.
    void tools.projects.list().then(list => { if (current) setProjects(list); }, () => {});
    return () => { current = false; };
  }, [tools]);
  return <ChatProjectPicker title={uiText('client.cliGui.projectChoose', { computer: computer.name })}
    load={directories} mutate={tools.projectBrowser.mutate} cwd={cwd} projects={projects} close={close}
    choose={project => {
      const folder = directoryProject(project.cwd);
      controller.chooseDraftProject({ ...folder, cwd: projectKey(computer.deviceId, folder.cwd) });
      close();
    }} />;
}

export function ProjectComputerPicker({ controller, navigation, location, disabled, fixed }: Props) {
  const { token } = theme.useToken();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<RemoteComputer>();
  const [devices, setDevices] = useState<RemoteComputer[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<InputRef>(null);
  const list = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const agent = navigation.localAgents?.current ?? navigation.current;
  const local = navigation.localDevice;
  const title = uiText('client.cliGui.projectComputer');
  const deviceName = [local, ...navigation.devices, ...devices].find(item =>
    item && item.deviceId === location?.deviceId)?.name;
  const label = location ? uiText('client.cliGui.projectOn', { computer: deviceName || location.deviceId }) : title;
  useEffect(() => { if (disabled) { setOpen(false); setTarget(undefined); } }, [disabled]);
  const refresh = async () => {
    if (pending.current) return;
    pending.current = true; setLoading(true); setError('');
    try {
      const hosts = await controller.loadRemoteComputers();
      setDevices(hosts.filter(item => !isAndroidDevice(item) && item.deviceId !== agent?.deviceId
        && projectDeviceId(item.deviceId)));
    } catch {
      setDevices([]); setError(uiText('client.cliGui.projectUnavailable'));
    } finally {
      pending.current = false; setLoading(false);
    }
  };
  const close = () => { setOpen(false); setTarget(undefined); trigger.current?.focus(); };
  const matches = computerCandidates(devices, query);
  const localIndex = matches.findIndex(host => host.deviceId === local?.deviceId);
  if (localIndex > 0) matches.unshift(...matches.splice(localIndex, 1));
  const agentLabel = uiText('client.cliGui.projectAgent');
  const showAgent = agent && [agentLabel, agent.name].join(' ').toLocaleLowerCase()
    .includes(query.trim().toLocaleLowerCase());
  const panel = <div className={picker.panel} style={{
    '--picker-hover': token.colorFillTertiary, '--picker-muted': token.colorTextSecondary,
  } as CSSProperties} onKeyDown={event => {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const options = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'ArrowDown' ? index + 1 : index < 0 ? options.length - 1 : index - 1;
    event.preventDefault();
    if (options[next]) options[next].focus(); else search.current?.focus();
  }}>
    <div className={styles.level}><p className={styles.hint}>
      {uiText('client.cliGui.projectHint', { agent: agent?.name ?? agentLabel })}
    </p></div>
    <div role="menu" aria-label={title} aria-busy={loading} className={`${picker.list} ${styles.list}`} ref={list}>
      {showAgent && <button type="button" role="menuitemradio" aria-checked={!location} className={picker.option}
        onClick={() => { if (location) void controller.selectProject(null); close(); }}>
        <Monitor size={18} /><ComputerIdentity name={agent.name} device={agent} />
        <small className={styles.agentReason}>{agentLabel}</small>{!location && <Check size={15} />}
      </button>}
      {matches.map(host => {
        const selected = host.deviceId === location?.deviceId;
        const here = host.deviceId === local?.deviceId;
        const Icon = here ? Laptop : Monitor;
        const reason = !host.online ? 'client.chat.offline' : !host.available ? 'client.localAgent.unavailable'
          : here ? 'client.composer.thisComputer' : undefined;
        return <button type="button" key={host.deviceId} role="menuitemradio" aria-checked={selected}
          className={picker.option} disabled={loading || !canReferenceDevice(host)}
          onClick={() => { setOpen(false); setTarget(host); }}>
          <Icon size={18} className={host.online ? styles.online : undefined} />
          <ComputerIdentity name={host.name} device={host} />
          {reason && <small className={styles.agentReason}>{uiText(reason)}</small>}
          {selected && <Check size={15} />}
        </button>;
      })}
    </div>
    {error && <p role="alert" className={styles.hint}>{error}</p>}
    {!error && !loading && (!devices.some(canReferenceDevice) || (!matches.length && !showAgent)) &&
      <p className={styles.hint}>{uiText(query.trim() ? 'client.workspaceSettings.noMatchingComputers'
        : 'client.cliGui.projectRequirements')}</p>}
    <ComputerSearchBar inputRef={search} query={query} onQueryChange={setQuery}
      searchLabel={uiText('client.workspaceSettings.searchComputers')}
      refreshLabel={uiText('client.workspaceSettings.refreshComputerList')} refresh={{ loading, error, refresh }} />
  </div>;
  return <>
    <Popover trigger="click" placement="topLeft" arrow={false} open={open && !disabled} content={panel}
      onOpenChange={next => {
        if (disabled) return;
        setOpen(next);
        if (next) { setQuery(''); void refresh(); }
      }}
      afterOpenChange={next => { if (next) search.current?.focus(); }}
      styles={{ root: { maxWidth: 400 }, body: { padding: 0, borderRadius: 20, overflow: 'hidden' } }}>
      <button type="button" ref={trigger} data-project-computer className={`${picker.name} ${styles.projectComputer}`}
        title={fixed ? uiText('client.cliGui.projectFixed') : label} aria-label={label}
        aria-haspopup={fixed ? undefined : 'menu'} aria-expanded={open} disabled={disabled}>
        <FolderGit2 size={16} /><span>{location && location.deviceId === local?.deviceId
          ? uiText('client.cliGui.projectOn', { computer: uiText('client.composer.thisComputer') })
          : label}</span>{!fixed && <ChevronDown size={13} />}
      </button>
    </Popover>
    {target && !disabled && <ChooseProject controller={controller} computer={target} close={close}
      cwd={target.deviceId === location?.deviceId ? location.cwd : undefined} />}
  </>;
}
