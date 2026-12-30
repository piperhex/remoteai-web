import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { Dropdown, Input, Spin, theme, type InputRef, type MenuProps } from 'antd';
import { AppWindow, CirclePlay, Ellipsis, Info, Monitor, RotateCw, Search, SlidersHorizontal,
  Smartphone, Star, Trash2, X } from 'lucide-react';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { useAppManagement } from './AppManagement';
import managementStyles from './AppManagement.module.less';
import { filterApps, label, oriented, type Filter } from './model';
import type { AndroidApp } from './protocol';
import type { Target, Workspace } from './useWorkspace';
import styles from './workspace.module.less';

const launchFilters: Filter[] = ['all', 'favorites', 'recent'];
const filters: Filter[] = [...launchFilters, 'running'];
const empty = { all: 'appsEmpty', favorites: 'noFavorites', recent: 'noRecent', running: 'noRunning' } as const;

export function AppIcon({ app }: { app: AndroidApp }) {
  if (!app.icon) return <AppWindow className={styles.icon} aria-hidden="true" />;
  return <img className={styles.icon} src={'data:image/png;base64,' + app.icon} draggable={false} alt="" />;
}

interface Props {
  workspace: Workspace;
  settings: (target: Target) => void;
  info: (target: Target) => void;
}

type RowProps = Props & { management: ReturnType<typeof useAppManagement> };
type AppMenu = (target: Target, favorite: boolean) => MenuProps;

function appMenu(props: RowProps, target: Target, favorite: boolean): MenuProps {
  const { workspace: ws, management } = props;
  const { session, app } = target;
  const open = (landscape: boolean) => ws.open(target, oriented(ws.configFor(target), landscape));
  const disabled = !session || !!ws.busy;
  return { items: [
    { key: 'open', icon: <CirclePlay size={16} />, label: label('open'), onClick: () => ws.open(target) },
    { key: 'landscape', icon: <Monitor size={16} />, label: label('landscape'), onClick: () => open(true) },
    { key: 'portrait', icon: <Smartphone size={16} />, label: label('portrait'), onClick: () => open(false) },
    { key: 'custom', icon: <SlidersHorizontal size={16} />, label: label('custom'),
      onClick: () => props.settings(target) },
    { type: 'divider' },
    { key: 'favorite', icon: <Star size={16} />, label: label(favorite ? 'unfavorite' : 'favorite'),
      onClick: () => ws.prefs.favorite(app.package) },
    { key: 'info', icon: <Info size={16} />, label: label('appInfo'), onClick: () => props.info(target) },
    { type: 'divider' },
    { key: 'restart', disabled, icon: <RotateCw size={16} />, label: label('restart'),
      onClick: () => ws.open(target, undefined, true) },
    { key: 'close', disabled, danger: true, icon: <X size={16} />, label: label('close'),
      onClick: () => { if (session) void ws.close(session); } },
    { type: 'divider' },
    { key: 'uninstall', danger: true, disabled: !app.removable || !management.enabled,
      title: management.unavailable ?? (app.removable === false ? label('systemApp') : undefined),
      icon: <Trash2 size={16} />, label: label('uninstallApp'), onClick: () => management.uninstall(app) },
  ] };
}

function LaunchRow({ workspace: ws, app, onPick, menu: getMenu }: {
  workspace: Workspace; app: AndroidApp; onPick?: () => void; menu?: AppMenu;
}) {
  const target = ws.target(app);
  const session = target.session;
  const favorite = ws.prefs.favorites.includes(app.package);
  const menu = getMenu?.(target, favorite);
  const selected = !!session && session.id === ws.active?.id;
  const launch = () => {
    onPick?.();
    ws.open(target);
  };
  const row = <div className={styles.row} data-active={selected} data-package={app.package} role="listitem">
    <button type="button" className={styles.launch} title={app.name} aria-label={app.name}
      aria-pressed={selected} onClick={launch}>
      <AppIcon app={app} /><span className={styles.name}>{app.name}</span>
      {favorite && <Star size="1em" fill="currentColor" className={styles.star} aria-label={label('favorites')} />}
      {session && <span className={styles.dot} data-online={session.connected} role="img"
        aria-label={label(session.connected ? 'running' : 'disconnected')} />}
    </button>
    {menu && <Dropdown menu={menu} trigger={['click']} overlayClassName={styles.menu}>
      <button type="button" className={styles.quick} aria-label={label('actions', { app: app.name })}>
        <Ellipsis size="1.28em" />
      </button>
    </Dropdown>}
  </div>;
  return menu ? <ThreadContextMenu menu={menu} overlayClassName={styles.menu}>{row}</ThreadContextMenu> : row;
}

function useRows(apps: AndroidApp[], selected?: string) {
  const { token } = theme.useToken();
  const height = Math.max(42, 2 * token.fontSize + 18);
  const list = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ y: 0, height: 640 });
  const measure = () => {
    const element = list.current;
    if (element) setViewport({ y: element.scrollTop, height: element.clientHeight });
  };
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, []);
  const index = apps.findIndex(app => app.package === selected);
  useLayoutEffect(() => {
    const node = list.current;
    if (!node || index < 0) return;
    const top = index * height;
    if (top < node.scrollTop) node.scrollTop = top;
    if (top + height > node.scrollTop + node.clientHeight) node.scrollTop = top + height - node.clientHeight;
    measure();
  }, [index, height, selected]);
  const start = Math.max(0, Math.floor(viewport.y / height) - 4);
  const end = Math.ceil((viewport.y + viewport.height) / height) + 4;
  return { list, height, measure, start, rows: apps.slice(start, end) };
}

interface ListProps {
  workspace: Workspace;
  searchRef?: Ref<InputRef>;
  onPick?: () => void;
  extra?: ReactNode;
  menu?: AppMenu;
}

export function AppList({ workspace: ws, searchRef, onPick, extra, menu }: ListProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const apps = useMemo(() => filterApps(ws.catalog.apps, ws.running, ws.prefs, { query, filter }),
    [ws.catalog.apps, ws.running, ws.prefs.favorites, ws.prefs.recent, query, filter]);
  const view = useRows(apps, onPick ? undefined : ws.active?.app.package);
  const reset = () => {
    if (view.list.current) view.list.current.scrollTop = 0;
    view.measure();
  };
  const loading = ws.catalog.loading || ws.loading;
  const offline = ws.device?.status ?? 'noDevice';
  const emptyLabel = query ? 'noMatches' : empty[filter];
  const status = offline === 'online' ? label(ws.catalog.error ?? emptyLabel) : onPick && label(offline);
  const navigation = (event: KeyboardEvent<HTMLElement>) => {
    if (!onPick || event.nativeEvent.isComposing || !['Enter', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const buttons = Array.from(view.list.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) buttons[0]?.click();
    else if (event.key === 'ArrowDown') buttons[current + 1]?.focus();
    else if (event.key === 'ArrowUp' && current > 0) buttons[current - 1]?.focus();
    else return;
    event.preventDefault();
  };
  return <>
    <div className={styles.tools}>
      <div className={managementStyles.search}>
        <Input allowClear ref={searchRef} prefix={<Search size="1.15em" />} placeholder={label('search')}
          value={query} onKeyDown={navigation}
          aria-label={label('search')} onChange={event => { reset(); setQuery(event.target.value); }} />
        {extra}
      </div>
      <div className={styles.filters}>
        {(onPick ? launchFilters : filters).map(item => <button key={item} type="button" aria-pressed={item === filter}
          onClick={() => { reset(); setFilter(item); }}>{label(item)}</button>)}
      </div>
    </div>
    <div ref={view.list} className={styles.list} onScroll={view.measure} role="list" aria-label={label('appList')}
      aria-busy={loading} tabIndex={0} onKeyDown={navigation}>
      {apps.length > 0 ? <div style={{ height: apps.length * view.height, position: 'relative' }}>
        <div className={styles.rows} style={{ top: view.start * view.height, gridAutoRows: view.height }}>
          {view.rows.map(app => <LaunchRow key={app.package} workspace={ws} app={app}
            onPick={onPick} menu={menu} />)}
        </div>
      </div> : (loading || status) && <div className={styles.listEmpty} role="status">
        {loading ? <><Spin size="small" />{label('appsLoading')}</> : status}
      </div>}
    </div>
  </>;
}

export function Applications(props: Props) {
  const ws = props.workspace;
  const management = useAppManagement(ws);
  const menu: AppMenu = (target, favorite) => appMenu({ ...props, management }, target, favorite);
  return <>
    <AppList workspace={ws} extra={management.button} menu={menu} />
    <footer className={styles.footer}><span className={styles.dot} data-online={!!ws.running.length} />
      {label('count', { count: ws.running.length })}
    </footer>
    {management.dialogs}
  </>;
}
