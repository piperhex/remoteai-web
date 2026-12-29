import { useCallback, useContext, useRef } from 'react';
import { ConfigProvider } from 'antd';
import { BrowserNavigationContext } from '../../../../shared/browser/BrowserNavigationProvider';
import WebhookPage from '../../../../shared/webhooks/WebhookPage';
import type { WebhookProps } from '../../../../shared/webhooks/WebhookView';
import { useChatViewport } from '../chat/useChatViewport';

export default function Webhooks(props: WebhookProps & { mobile: boolean; active: boolean }) {
  const browser = useContext(BrowserNavigationContext);
  const surface = useRef<HTMLDivElement>(null);
  const popupContainer = useCallback(() => surface.current ?? document.body, []);
  useChatViewport(props.mobile && props.active);
  // Keep the tab bar usable during editing. The popups hide with their page when another tab is selected.
  return <div ref={surface} className={props.mobile ? 'webhook-phone' : undefined}
    style={{ display: props.active ? (props.mobile ? 'flex' : 'contents') : 'none' }}>
    <ConfigProvider getPopupContainer={props.mobile ? popupContainer : undefined}>
      <WebhookPage {...props} openWebsite={url => browser?.openWebsite(url, { resolved: true })} />
    </ConfigProvider>
  </div>;
}
