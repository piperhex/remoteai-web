import { ExternalLink, Undo2 } from 'lucide-react';
import { t } from '../../localization/browserClient';

export function DetachedDisplayNotice({ restore }: { restore: () => void }) {
  return <div className="rd-detached-notice">
    <ExternalLink size={26} aria-hidden="true" />
    <p role="status">{t('client.remoteDesktop.displayWindowOpen')}</p>
    <button type="button" onClick={restore}><Undo2 size={15} />{t('client.remoteDesktop.restoreDisplayHere')}</button>
  </div>;
}
