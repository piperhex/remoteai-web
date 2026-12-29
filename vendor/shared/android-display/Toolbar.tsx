import { Dropdown, Popover, Slider, Tooltip, type MenuProps } from 'antd';
import { Activity, ArrowLeft, Camera, Check, Ellipsis, Fullscreen, Gamepad2, House, Keyboard, Minimize, PanelsTopLeft,
  RefreshCw, Settings2, SquareStack, Volume2, VolumeX, ZoomIn, type LucideIcon } from 'lucide-react';
import { label } from './model';
import { OrientationButton } from './OrientationButton';
import type { DisplayConfig } from './protocol';
import type { Video } from './useVideo';
import styles from './workspace.module.less';

export type Action = 'capture' | 'settings' | 'fullscreen' | 'restart' | 'stats' | 'keymap';
interface Props {
  video: Video;
  config: DisplayConfig;
  busy: boolean;
  rotate: (config: DisplayConfig) => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  fullscreen: boolean;
  stats: boolean;
  act: (action: Action) => void;
}

function Tool({ title, icon: Icon, onClick, disabled, global, active }: {
  title: string; icon: LucideIcon; onClick?: () => void; disabled?: boolean; global?: boolean; active?: boolean;
}) {
  const message = global ? title + ' · ' + label('globalDisabled') : title;
  return <Tooltip title={message} mouseEnterDelay={0.45} placement="bottom">
    <span className={global ? styles.global : undefined}>
      <button type="button" className={styles.action} aria-label={title} data-active={active}
        aria-description={global ? label('globalDisabled') : undefined} onClick={onClick} disabled={global || disabled}>
        <Icon />
      </button>
    </span>
  </Tooltip>;
}

function Volume({ video }: { video: Video }) {
  const { volume, setVolume, toggleMute, noAudio } = video;
  const title = label(volume && !noAudio ? 'mute' : 'unmute');
  const Icon = volume && !noAudio ? Volume2 : VolumeX;
  return <Popover placement="bottom" trigger={['hover', 'focus']} content={<div className={styles.volume}>
    {!noAudio && <Slider min={0} max={1} step={0.01} value={volume} onChange={setVolume}
      tooltip={{ formatter: value => Math.round((value ?? 0) * 100) + '%' }} ariaLabelForHandle={label('volume')} />}
    {label(noAudio ? 'noAudio' : 'audioHint')}
  </div>}>
    <button type="button" className={styles.action} aria-label={title} aria-disabled={noAudio}
      onClick={noAudio ? undefined : toggleMute}><Icon /></button>
  </Popover>;
}

function Zoom({ zoom, setZoom }: Pick<Props, 'zoom' | 'setZoom'>) {
  const options = [0, 0.5, 0.75, 1, 1.25, 1.5, 2];
  const name = (value: number) => {
    if (!value) return label('fit');
    if (value === 1) return label('original') + ' · 100%';
    return value * 100 + '%';
  };
  return <Dropdown trigger={['click']} menu={{ selectedKeys: [String(zoom)], selectable: true,
    items: options.map(value => ({ key: String(value), label: name(value), onClick: () => setZoom(value) })) }}
    overlayClassName={styles.menu}>
    <button type="button" className={styles.action} title={name(zoom)} aria-label={label('zoom')}>
      {zoom ? <ZoomIn /> : <PanelsTopLeft />}
    </button>
  </Dropdown>;
}

export function Toolbar(props: Props) {
  const { video, fullscreen, stats, act } = props;
  const more: MenuProps = { items: [
    { key: 'settings', label: label('settings'), icon: <Settings2 size={16} />, onClick: () => act('settings') },
    { key: 'stats', label: label('stats'), icon: stats ? <Check size={16} /> : <Activity size={16} />,
      onClick: () => act('stats') },
    { key: 'restart', label: label('restart'), icon: <RefreshCw size={16} />, onClick: () => act('restart') },
  ] };
  return <div className={styles.toolbar} role="toolbar" aria-label={label('toolbar')}>
    <Tool title={label('back')} icon={ArrowLeft} onClick={video.back} disabled={!video.size} />
    <Tool title={label('home')} icon={House} global />
    <Tool title={label('tasks')} icon={SquareStack} global />
    <span className={styles.divider} />
    <OrientationButton config={props.config} onChange={props.rotate} disabled={props.busy || !video.size} />
    <Tool title={label('capture')} icon={Camera} onClick={() => act('capture')} disabled={!video.size} />
    <Volume video={video} />
    <Tool title={label(props.config.computerInput ? 'usingComputerInput' : 'usingPhoneInput')} icon={Keyboard}
      active={!!props.config.computerInput} onClick={() => act('settings')} disabled={props.busy} />
    <Tool title={label('keymap')} icon={Gamepad2} onClick={() => act('keymap')} disabled={!video.size || props.busy} />
    <Zoom zoom={props.zoom} setZoom={props.setZoom} />
    <span className={styles.toolbarSpace} />
    {video.size && <span className={styles.resolution}>{video.size.width} × {video.size.height}</span>}
    <Tool title={label(fullscreen ? 'exitFullscreen' : 'fullscreen')} icon={fullscreen ? Minimize : Fullscreen}
      onClick={() => act('fullscreen')} />
    <Dropdown trigger={['click']} menu={more} overlayClassName={styles.menu}>
      <button type="button" aria-label={label('more')} title={label('more')} className={styles.action}>
        <Ellipsis />
      </button>
    </Dropdown>
  </div>;
}
