import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Dropdown, Input, Spin, theme, type MenuProps } from 'antd';
import { AppWindow, CirclePlay, Ellipsis, Info, Monitor, RotateCw, Search, SlidersHorizontal,
  Smartphone, Star, Trash2, X } from 'lucide-react';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { useAppManagement } from './AppManagement';
import managementStyles from './AppManagement.module.less';
import { DEFAULT_CONFIG, filterApps, label, oriented, type Filter } from './model';
import type { AndroidApp } from './protocol';
import type { Target, Workspace } from './useWorkspace';
import styles from './workspace.module.less';

const filters: Filter[] = ['all', 'favorites', 'recent', 'running'];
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

type RowProps = Props & { app: AndroidApp; management: ReturnType<typeof useAppManagement> };

function appMenu(props: RowProps, target: Target, favorite: boolean): MenuProps {
  const { workspace: ws, management } = props;
  const { session, app } = target;
  const open = (landscape: boolean) => ws.open(target, oriented(session?.config ?? DEFAULT_CONFIG, landscape));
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

function Row(props: RowProps) {
  const { workspace: ws, app } = props;
  const target = ws.target(app);
  const session = target.session;
  const favorite = ws.prefs.favorites.includes(app.package);
  const selected = !!session && session.id === ws.active?.id;
  const menu = appMenu(props, target, favorite);
  return <ThreadContextMenu menu={menu} overlayClassName={styles.menu}>
    <div className={styles.row} data-active={selected} data-package={app.package} role="listitem">
      <button type="button" className={styles.launch} title={app.name} aria-label={app.name}
        aria-pressed={selected} onClick={() => ws.open(target)}>
        <AppIcon app={app} /><span className={styles.name}>{app.name}</span>
        {favorite && <Star size="1em" fill="currentColor" className={styles.star} aria-label={label('favorites')} />}
        {session && <span className={styles.dot} data-online={session.connected} role="img"
          aria-label={label(session.connected ? 'running' : 'disconnected')} />}
      </button>
      <Dropdown menu={menu} trigger={['click']} overlayClassName={styles.menu}>
        <button type="button" className={styles.quick} aria-label={label('actions', { app: app.name })}>
          <Ellipsis size="1.28em" />
        </button>
      </Dropdown>
    </div>
  </ThreadContextMenu>;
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

export function Applications(props: Props) {
  const ws = props.workspace;
  const management = useAppManagement(ws);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const apps = useMemo(() => filterApps(ws.catalog.apps, ws.running, ws.prefs, { query, filter }),
    [ws.catalog.apps, ws.running, ws.prefs.favorites, ws.prefs.recent, query, filter]);
  const view = useRows(apps, ws.active?.app.package);
  const reset = () => { if (view.list.current) view.list.current.scrollTop = 0; };
  const loading = ws.catalog.loading || ws.loading;
  const status = ws.device?.status === 'online' ? label(query ? 'noMatches' : empty[filter]) : undefined;
  return <>
    <div className={styles.tools}>
      <div className={managementStyles.search}>
        <Input allowClear prefix={<Search size="1.15em" />} placeholder={label('search')} value={query}
          aria-label={label('search')} onChange={event => { reset(); setQuery(event.target.value); }} />
        {management.button}
      </div>
      <div className={styles.filters}>
        {filters.map(item => <button key={item} type="button" aria-pressed={item === filter}
          onClick={() => { reset(); setFilter(item); }}>{label(item)}</button>)}
      </div>
    </div>
    <div ref={view.list} className={styles.list} onScroll={view.measure} role="list" aria-label={label('appList')}
      aria-busy={loading} tabIndex={0}>
      {apps.length > 0 ? <div style={{ height: apps.length * view.height, position: 'relative' }}>
        <div className={styles.rows} style={{ top: view.start * view.height, gridAutoRows: view.height }}>
          {view.rows.map(app => <Row key={app.package} {...props} app={app} management={management} />)}
        </div>
      </div> : (loading || status) && <div className={styles.listEmpty} role="status">
        {loading ? <><Spin size="small" />{label('appsLoading')}</> : status}
      </div>}
    </div>
    <footer className={styles.footer}><span className={styles.dot} data-online={!!ws.running.length} />
      {label('count', { count: ws.running.length })}
    </footer>
    {management.dialogs}
  </>;
}
