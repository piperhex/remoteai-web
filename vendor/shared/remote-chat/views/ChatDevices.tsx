import { useLayoutEffect, useRef } from 'react';
import { t, useLanguage } from '../../localization/browserClient';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { computerDetails, onlineComputersFirst, type ChatComputer, type ComputerSystem } from '../devices';
import { ComputerIdentity } from '../ComputerIdentity';
import { ChatDeviceOption } from '../ChatDeviceOption';
import { Check, ChevronLeft, ChevronRight, Smartphone } from 'lucide-react';
import { useDeviceMenu, useDeviceMenuItems, type ChooseDevice } from '../useDeviceMenu';
import { ComputerSearchBar, type ComputerListRefresh } from '../ComputerSearchBar';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { useChatSurfaceTheme } from './useChatSurfaceTheme';
import './mobileChatDevices.less';

export function ChatDevices({ devices, choose, chooseLocal, localDeviceId, localSystem, onClose, refresh,
  phones, phone, agentHub, allowOffline }: {
  /** Cloud-backed inboxes remain available when a desktop is disconnected. */
  allowOffline?: boolean;
  agentHub?: boolean;
  phones?: ChatComputer[]; phone?: ChatComputer;
  devices: ChatComputer[]; choose: ChooseDevice; onClose: () => void; chooseLocal?: (target?: ChatComputer) => void;
  refresh?: ComputerListRefresh; localDeviceId?: string; localSystem?: ComputerSystem;
}) {
  useLanguage();
  const surfaceTheme = useChatSurfaceTheme();
  const desktop = useDesktopLayout();
  const menu = useDeviceMenu(phones);
  const { target, keyword, query, setQuery } = menu;
  const title = t(target ? 'client.phoneChat.host' : 'client.settings.chooseAComputer');
  const matches = desktop ? devices.filter(menu.matches) : onlineComputersFirst(devices);
  const items = useDeviceMenuItems(menu.phones, matches, !!agentHub);
  const showLocal = chooseLocal && t("client.composer.thisComputer").toLocaleLowerCase().includes(keyword);
  const list = useRef<HTMLDivElement>(null);
  const previous = useRef<string>();
  useLayoutEffect(() => {
    const panel = list.current;
    if (!panel || target?.deviceId === previous.current) return;
    panel.parentElement?.scrollTo(0, 0);
    if (desktop) {
      const next = target ? panel.querySelector<HTMLButtonElement>('button:not(:disabled)')
        : panel.querySelector<HTMLButtonElement>(`[data-phone-id="${previous.current}"]`);
      next?.focus();
    }
    previous.current = target?.deviceId;
  }, [target?.deviceId, desktop]);
  const back = (header: boolean) => target && <button type="button"
    className={header ? 'sheet-close' : 'chat-setting-entry'}
    aria-label={t('client.mobile.back')} onClick={menu.back}>
    <ChevronLeft size={18} />{!header && <strong>{title}</strong>}
  </button>;
  return <AdaptiveSheet open hideMobileHeader title={title} titleIcon={back(true)} width={400}
    onClose={onClose} className="chat-device-picker" style={surfaceTheme}>
    <div className="chat-settings" role="group" aria-label={title} ref={list}
      onKeyDown={event => {
        if (target && event.key === 'Escape') { event.stopPropagation(); menu.back(); }
      }}>
      {target && <div className="chat-phone-host">
        {back(false)}
        <p className="chat-muted">{t('client.phoneChat.hint', { phone: target.name })}</p>
      </div>}
      {showLocal && <button type="button" className="chat-setting-entry" onClick={() => chooseLocal?.(target)}>
        <ComputerIdentity name={<strong>{t("client.composer.thisComputer")}</strong>} device={localSystem} /></button>}
      {items.map(({ device, isPhone, link }) => {
        const isLocal = !isPhone && device.deviceId === localDeviceId;
        const status = isLocal ? t("client.composer.thisComputer")
          : t(device.online ? "client.chat.online" : "client.chat.offline");
        const select = () => {
          if (isPhone) return menu.open(device);
          if (target) choose(device.deviceId, target);
          else choose(device.deviceId);
        };
        return <ChatDeviceOption key={device.deviceId} className="chat-setting-entry" device={device} link={link}
          data-phone-id={isPhone ? device.deviceId : undefined} aria-haspopup={isPhone ? 'menu' : undefined}
          aria-pressed={isPhone ? phone?.deviceId === device.deviceId : undefined}
          aria-label={isPhone ? t('client.phoneChat.choose', { phone: device.name }) : `${device.name} ${status}`}
          aria-description={isPhone ? undefined : computerDetails(device)}
          disabled={!allowOffline && !isPhone && !device.online} onClick={select}>
          {isPhone && !agentHub && <Smartphone size={18} />}
          <ComputerIdentity name={<strong>{device.name}</strong>} device={device} />
          <span data-presence={isLocal ? undefined : device.online ? 'online' : 'offline'}>{status}</span>
          {isPhone && phone?.deviceId === device.deviceId && <Check size={16} />}
          {isPhone && <ChevronRight size={16} />}
        </ChatDeviceOption>;
      })}
      {target && !chooseLocal && !devices.some(item => item.online)
        ? <p className="chat-muted">{t('client.phoneChat.noHost')}</p>
        : !devices.length && !phones?.length
          && <p className="chat-muted">{t("client.chat.openRemoteAiOnYourComputerAndSignInWith")}</p>}
      {!!keyword && !showLocal && !items.length
        && <p className="chat-muted">{t("client.workspaceSettings.noMatchingComputers")}</p>}
      {desktop && refresh?.error && <p className="chat-error" role="alert">{refresh.error}</p>}
      {desktop && <ComputerSearchBar query={query} onQueryChange={setQuery}
        searchLabel={t(phones?.length && !target
          ? 'client.phoneChat.search' : 'client.workspaceSettings.searchComputers')}
        refreshLabel={t("client.workspaceSettings.refreshComputerList")} refresh={refresh} />}
    </div>
  </AdaptiveSheet>;
}
