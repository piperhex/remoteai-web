import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft } from 'lucide-react';
import type { Language } from '@remoteai/i18n';
import { isTauri } from '@tauri-apps/api/core';
import type { Window as NativeWindow } from '@tauri-apps/api/window';
import { BrowserContents } from '../provider-market/ProviderBrowser';
import { BrowserResourcesContext } from '../file-preview/workspace/browserResources';
import { NavigationBrowserHomeContext, NavigationBrowserSurface } from './NavigationBrowserSurface';
import { useNavigationBrowserHome, type BrowserHomeTransport } from './useNavigationBrowserHome';
import { BrowserNavigationContext } from './BrowserNavigationProvider';
import { useWebsiteTabs } from '../file-preview/workspace/useWebsiteTabs';
import { marketText } from '../provider-market/i18n';
import { uiText } from '../localization/uiText';
import { useCompactBrowser } from './bookmarks/useCompactBrowser';
import './browserPage.css';
import { BrowserClientContext } from '../file-preview/workspace/browserClient';
import { useBrowserTabWindows } from './tabWindows/useBrowserTabWindows';
import type { BrowserPopup } from './tabWindows/popup';

const backLabels = {
  lounge: 'client.lounge.backToChat', mailbox: 'client.mail.back', notes: 'client.mobile.back',
  boards: 'client.mobile.back', 'mind-map': 'client.mobile.back', workbooks: 'client.mobile.back',
  presentations: 'client.mobile.back', webhooks: 'client.mobile.back',
} as const;

function DetachedWindow({ popup, children }: {
  popup: BrowserPopup; children: (fullscreen: boolean, toggle: () => void) => ReactNode;
}) {
  const doc = popup.container.ownerDocument;
  const [fullscreen, setFullscreen] = useState(!!doc.fullscreenElement);
  useEffect(() => {
    const changed = () => setFullscreen(!!doc.fullscreenElement);
    doc.addEventListener('fullscreenchange', changed);
    return () => doc.removeEventListener('fullscreenchange', changed);
  }, [doc]);
  const toggle = () => {
    const change = doc.fullscreenElement ? doc.exitFullscreen() : popup.container.requestFullscreen();
    void change.catch(error => console.debug('Browser fullscreen unavailable', error));
  };
  return createPortal(<section className="pm-browser browser-main-page">{children(fullscreen, toggle)}</section>,
    popup.container);
}

/** Reuse the established engine and tabs without tying the main browser to a conversation. */
export function BrowserPage({ language, active = true, onClose, onReferenced, homeBaseUrl, homeTransport, sidebarToggle,
  tabBarHost, windowControls, detachedWindowControls, returnAtStart, returnTo }: {
  language: Language; active?: boolean; onClose?: () => void; onReferenced?: () => void; homeBaseUrl?: string;
  homeTransport?: BrowserHomeTransport; sidebarToggle?: ReactNode;
  tabBarHost?: HTMLElement | null; windowControls?: ReactNode; returnAtStart?: boolean;
  returnTo?: keyof typeof backLabels;
  detachedWindowControls?: (target: NativeWindow) => ReactNode;
}) {
  const navigation = useContext(BrowserNavigationContext);
  const standalone = useWebsiteTabs();
  const browser = navigation?.browser ?? standalone;
  const client = useContext(BrowserClientContext);
  const [expanded, setExpanded] = useState(false);
  const host = useRef<HTMLElement>(null);
  const windows = useBrowserTabWindows(browser, () => (!expanded && tabBarHost) || host.current, marketText(language));
  const compact = useCompactBrowser() && !isTauri();
  const backLabel = returnTo && uiText(backLabels[returnTo], {}, language);
  const tabBarStart = backLabel ? <>{sidebarToggle}
    <button type="button" title={backLabel} aria-label={backLabel} onClick={onClose}>
      <ArrowLeft size={17} /></button></> : sidebarToggle;
  const homeUrl = useNavigationBrowserHome(homeBaseUrl, (active || windows.popups.length > 0) && !compact, homeTransport);
  useEffect(() => { if (!active) setExpanded(false); }, [active]);
  useLayoutEffect(() => {
    const element = host.current;
    if (!expanded || !compact || !active || !element) return;
    // The top layer fills the viewport without moving the retained page out of its transformed tab track.
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    document.addEventListener('keydown', escape);
    if (typeof element.showPopover === 'function') {
      element.setAttribute('popover', 'manual'); element.showPopover();
    }
    return () => {
      document.removeEventListener('keydown', escape);
      if (element.hasAttribute('popover')) { element.hidePopover(); element.removeAttribute('popover'); }
    };
  }, [active, compact, expanded]);
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (!browser.tabs.length) browser.ensureInitialTab();
  }, [browser.ensureInitialTab]);
  const contents = (fullscreen: boolean, toggle: () => void, popup?: BrowserPopup) => {
    const model = windows.forWindow(popup?.id);
    const tab = model.tabs.find(entry => entry.id === model.activeId);
    const owner = tab?.dataPage?.client ?? tab?.extensionOptions?.client ?? tab?.automationClient ?? client;
    const controls = popup ? popup.nativeWindow && detachedWindowControls?.(popup.nativeWindow) : windowControls;
    return <BrowserClientContext.Provider value={owner}>
      <BrowserContents {...model} embedded mainBrowser returnAtStart={!popup && (!!returnTo || returnAtStart)}
        onReferenced={onReferenced} language={language}
        open={!!popup || active} Surface={NavigationBrowserSurface} popupDocument={popup?.container.ownerDocument}
        tabBarStart={!popup && tabBarStart} tabBarHost={popup || expanded ? null : tabBarHost}
        windowControls={controls} onClose={() => { setExpanded(false); onClose?.(); }}
        fullscreen={fullscreen} toggleFullscreen={toggle} />
    </BrowserClientContext.Provider>;
  };
  return <BrowserResourcesContext.Provider value={browser.resources}>
    <NavigationBrowserHomeContext.Provider value={compact ? '' : homeUrl}>
    <section ref={host} hidden={!active} className={`pm-browser browser-main-page${expanded ? ' browser-main-expanded' : ''}`}
    aria-label={marketText(language)('market.browserNavigation')}>
    {contents(expanded, () => setExpanded(value => !value))}
  </section>
  {windows.popups.map(popup => <DetachedWindow key={popup.id} popup={popup}>
    {(fullscreen, toggle) => contents(fullscreen, toggle, popup)}</DetachedWindow>)}
  </NavigationBrowserHomeContext.Provider></BrowserResourcesContext.Provider>;
}
