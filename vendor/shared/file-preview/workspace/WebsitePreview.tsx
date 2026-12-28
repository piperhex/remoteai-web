import { ExternalLink } from 'lucide-react';
import { isHostedWebApp } from '../../platform/localBackend';
import { openWebsiteInBrowser } from '../../conversation/WebsiteLinkMenu';
import { BrowserContents } from '../../provider-market/ProviderBrowser';
import { BrowserResourcesContext, ResourceBrowserSurface } from './browserResources';
import { guiLanguage, uiText } from '../../localization/uiText';
import { CopyButton } from '../../conversation/CopyButton';
import { PreviewNavigation, type PreviewNavigationState } from './PreviewNavigation';
import type { useWebsiteTabs } from './useWebsiteTabs';
import './websitePreview.css';

export function WebsitePreview(props: {
  browser: ReturnType<typeof useWebsiteTabs>; active: boolean; resizing: boolean;
  navigation?: PreviewNavigationState; expanded: boolean; toggleExpanded: () => void; onClose: () => void;
}) {
  const browser = props.browser;
  const current = browser.tabs.find(tab => tab.id === browser.activeId);
  const url = current?.url ?? '';
  const requiresClient = isHostedWebApp && Object.keys(current?.headers ?? {}).length > 0;
  const externalUrl = !requiresClient && /^https?:\/\//i.test(url) ? url : '';
  const openBrowser = () => { if (externalUrl) void openWebsiteInBrowser(externalUrl); };
  const openLabel = uiText(isHostedWebApp ? 'client.terminal.openOnHostBrowser'
    : 'client.workspaceActions.openInBrowser');
  return <section className="pm-browser website-preview-browser" aria-label={uiText('client.workspaceActions.webPreview')}>
    <BrowserResourcesContext.Provider value={browser.resources}>
    <BrowserContents {...browser} embedded language={guiLanguage()} open={props.active && !props.resizing}
      suspendMedia={!props.active}
      Surface={ResourceBrowserSurface} fullscreen={props.expanded} toggleFullscreen={props.toggleExpanded}
      onClose={props.onClose} onCloseTab={id => browser.onCloseTab(id,
        browser.tabs.length === 1 ? props.onClose : undefined)}
      onCloseTabs={ids => browser.onCloseTabs(ids,
        browser.tabs.every(tab => ids.includes(tab.id)) ? props.onClose : undefined)}
      tabBarStart={props.navigation && (props.navigation.canGoBack || props.navigation.canGoForward)
        ? <PreviewNavigation navigation={props.navigation} /> : undefined}
      actions={<><CopyButton text={url} label={uiText('client.mobile.copyLink')} />
        <button type="button" aria-label={openLabel} disabled={!externalUrl}
          title={requiresClient ? uiText('client.hostedBrowser.headersOnClientHint') : openLabel}
          onClick={openBrowser}><ExternalLink size={16} /></button></>} />
    </BrowserResourcesContext.Provider>
  </section>;
}
