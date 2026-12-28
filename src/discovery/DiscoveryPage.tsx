import { ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import { resources } from '@remoteai/i18n/desktop';
import { DiscoveryCard } from '../../../../shared/navigation/DiscoveryCard';
import { deviceLabelParts } from '../../../../shared/navigation/discovery';
import type { DiscoveryPins } from '../../../../shared/navigation/useDiscoveryPins';
import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { DownloadCountIcon } from '../../../../shared/downloads/DownloadCountIcon';
import { UnreadNavigationIcon } from '../../../../shared/lounge/LoungeIcon';
import { badgeCount } from '../../../../shared/webhooks/pending';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { useMobilePageThemeColor } from '../theme/useMobilePageThemeColor';
import {
  desktopDiscoveryEntries, discoveryPreferences, webDiscoveryEntries,
  type DesktopDiscoveryTool,
} from './tools';
import './styles.css';
import './mobile.less';

export function DiscoveryPage({ owner, loungeUnread = 0, mailUnread = 0, webhookPending = 0, pins, onOpen }: {
  owner?: string;
  loungeUnread?: number;
  mailUnread?: number;
  webhookPending?: number;
  pins: DiscoveryPins<DesktopDiscoveryTool>;
  onOpen: (page: typeof webDiscoveryEntries[number]['page'] | DesktopDiscoveryTool) => void;
}) {
  const language = useLanguage();
  const desktop = useDesktopLayout();
  useMobilePageThemeColor('#f4f5f7');
  const entries = desktop ? desktopDiscoveryEntries : webDiscoveryEntries;
  const counts: Partial<Record<typeof entries[number]['page'], number>> = {
    lounge: loungeUnread, mailbox: desktop ? 0 : mailUnread, webhooks: badgeCount(webhookPending),
  };
  return <section className="discovery-page" aria-labelledby="discovery-title">
    <header className="discovery-header">
      {desktop && <Compass size={21} aria-hidden="true" />}
      <h1 id="discovery-title">{t('client.discovery.title')}</h1>
    </header>
    <div className="discovery-list">
      {entries.map(({ page, label, Icon }) => {
        const name = t(label);
        const icon = desktop ? <Icon size={25} aria-hidden /> : <Icon size={32} strokeWidth={1.5} aria-hidden />;
        const count = counts[page] ?? 0;
        const open = <button key={page} type="button" className={`discovery-row discovery-${page}`}
          aria-label={name} aria-description={count > 0 ? String(count) : undefined}
          aria-keyshortcuts={desktop ? 'Shift+F10' : undefined} onClick={() => onOpen(page)}>
          {page === 'downloads'
            ? <DownloadCountIcon owners={[owner]} target>{icon}</DownloadCountIcon>
            : count > 0 ? <UnreadNavigationIcon unread={count}>{icon}</UnreadNavigationIcon>
            : icon}
          <span className="discovery-label">
            {!desktop && page === 'devices'
              ? deviceLabelParts(name).map(part => <span key={part}>{part}</span>) : name}
          </span>
          {desktop && <ChevronRight className="discovery-chevron" size={20} aria-hidden="true" />}
        </button>;
        if (!desktop || !discoveryPreferences.accepts(page)) return open;
        const pinned = pins.pinned.includes(page);
        return <DiscoveryCard key={page} name={name} pinned={pinned} onToggle={() => pins.toggle(page)}
          actionLabel={resources[language][pinned ? 'discovery.remove' : 'discovery.add']}>{open}</DiscoveryCard>;
      })}
    </div>
  </section>;
}

export function DiscoveryBackButton({ onBack }: { onBack: () => void }) {
  useLanguage();
  return <button type="button" className="discovery-back" aria-label={t('client.discovery.back')} onClick={onBack}>
    <ChevronLeft size={22} aria-hidden="true" /><span>{t('client.discovery.title')}</span>
  </button>;
}
