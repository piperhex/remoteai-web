import { useEffect, useState, type ReactElement } from 'react';
import { message } from 'antd';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { copyBrowserImage, saveBrowserImage } from '../clipboardImage';
import { uiText } from '../localization/uiText';
import type { MarketText } from '../provider-market/i18n';

/** Remote page images have no native webpage menu. Retain their copy/save actions here. */
export function BrowserPreviewMenu({ active, source, annotate, reference, t, children }: {
  active: boolean; source: string; annotate?: () => void; reference?: () => void; t: MarketText; children: ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<{ source: string; annotate?: () => void; reference?: () => void }>();
  useEffect(() => { if (!active) setOpen(false); }, [active]);
  const perform = async (action: 'copy' | 'save') => {
    setOpen(false);
    if (!selected) return;
    try {
      if (action === 'copy') await copyBrowserImage(selected.source);
      else await saveBrowserImage(selected.source);
    } catch {
      void message.error({ content: uiText(action === 'copy' ? 'client.clipboard.imageCopySaveInstead'
        : 'client.errors.theOperationFailedPleaseTryAgain'), style: { maxWidth: 400, marginInline: 'auto' } });
    }
  };
  return <ThreadContextMenu open={open && active} disabled={!active} onOpenChange={value => {
    setOpen(value); if (value) setSelected({ source, annotate, reference });
  }} menu={{ 'aria-label': t('market.browserTabActions'), items: [
    { key: 'reference', label: t('market.browserReferencePage'), disabled: !reference,
      onClick: () => { setOpen(false); selected?.reference?.(); } },
    { key: 'annotate', label: t('market.browserAnnotateAndReference'), disabled: !annotate,
      onClick: () => { setOpen(false); selected?.annotate?.(); } },
    { type: 'divider' },
    { key: 'copy', label: uiText('client.workspaceActions.copyImage'), onClick: () => { void perform('copy'); } },
    { key: 'save', label: uiText('client.shared.downloadImage'), onClick: () => { void perform('save'); } },
  ] }}>{children}</ThreadContextMenu>;
}
