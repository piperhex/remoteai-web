import { useCallback, useId, useState } from 'react';
import { Globe, Maximize2, X } from 'lucide-react';
import { ProviderBrowserSurface } from '../browser/managed/ProviderBrowserSurface';
import { useWebsiteTabs } from '../file-preview/workspace/useWebsiteTabs';
import { t, useLanguage } from '../localization/browserClient';
import { ProviderBrowser } from '../provider-market/ProviderBrowser';
import styles from './webhooks.module.less';

function MinimizedPreview({ title, count, restore, close }: {
  title: string; count: number; restore: () => void; close: () => void;
}) {
  const restoreLabel = t('client.desktopGuiExtras.restorePreview');
  const closeLabel = t('client.mobile.closePreview');
  const titleId = useId();
  return <div className={styles.previewDock} role="group" aria-label={t('client.configLabels.builtInBrowser')}>
    <button type="button" aria-label={restoreLabel} aria-describedby={titleId} title={restoreLabel} onClick={restore}>
      <Globe size="1.3em" aria-hidden />
      <span id={titleId} dir="auto">{title}</span>
      {count > 1 && <strong>{count}</strong>}
      <Maximize2 size="1.1em" aria-hidden />
    </button>
    <button type="button" aria-label={closeLabel} title={closeLabel} onClick={close}><X size="1.2em" /></button>
  </div>;
}

/** The preview belongs to the Webhook page, independently of the selected delivery and the main browser. */
export function useWebhookPreview() {
  const language = useLanguage();
  const browser = useWebsiteTabs({ reuseTabs: false });
  const [minimized, setMinimized] = useState(false);
  const { tabs, activeId, open: openTab } = browser;
  const open = useCallback((url: string) => {
    openTab(url, true);
    setMinimized(false);
  }, [openTab]);
  const close = () => browser.onCloseTabs(tabs.map(tab => tab.id));
  const active = tabs.find(tab => tab.id === activeId);
  const title = t('client.configLabels.builtInBrowser');
  const visible = !!active && !minimized;
  return { open, visible, window: active && <>
    <ProviderBrowser {...browser} language={language} title={title} Surface={ProviderBrowserSurface}
      open={visible} onMinimize={() => setMinimized(true)} onClose={close} />
    {minimized && <MinimizedPreview title={active.title || title} count={tabs.length}
      restore={() => setMinimized(false)} close={close} />}
  </> };
}
