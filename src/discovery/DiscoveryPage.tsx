import { ChevronLeft, ChevronRight, Compass } from 'lucide-react';
import { resources } from '@remoteai/i18n/desktop';
import { DiscoveryCard } from '../../../../shared/navigation/DiscoveryCard';
import type { DiscoveryPins } from '../../../../shared/navigation/useDiscoveryPins';
import type { DiscoveryPage as DiscoveryDestination } from '../../../../shared/navigation/discovery';
import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { DownloadCountIcon } from '../../../../shared/downloads/DownloadCountIcon';
import { LoungeIcon, UnreadNavigationIcon } from '../../../../shared/lounge/LoungeIcon';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import {
  desktopDiscoveryEntries, desktopDiscoveryIcons, discoveryIcons, discoveryPreferences, webDiscoveryEntries,
  type DesktopDiscoveryTool,
} from './tools';
import './styles.css';

export function DiscoveryPage({ owner, loungeUnread = 0, mailUnread = 0, pins, onOpen }: {
  owner?: string;
  loungeUnread?: number;
  mailUnread?: number;
  pins: DiscoveryPins<DesktopDiscoveryTool>;
  onOpen: (page: Exclude<DiscoveryDestination, 'port-mappings'>) => void;
}) {
  const language = useLanguage();
  const desktop = useDesktopLayout();
  const entries = desktop ? desktopDiscoveryEntries : webDiscoveryEntries.filter(entry => entry.page !== 'browser');
  const icons = desktop ? desktopDiscoveryIcons : discoveryIcons;
  return <section className="discovery-page" aria-labelledby="discovery-title">
    <header className="discovery-header">
      {desktop && <Compass size={21} aria-hidden="true" />}
      <h1 id="discovery-title">{t('client.discovery.title')}</h1>
    </header>
    <div className="discovery-list">
      {entries.map(({ page, label }) => {
        const Icon = icons[page];
        const name = t(label);
        const count = !desktop && page === 'mailbox' ? mailUnread : 0;
        const open = <button key={page} type="button" className={`discovery-row discovery-${page}`}
          aria-label={name} aria-description={count > 0 ? String(count) : undefined}
          aria-keyshortcuts={desktop ? 'Shift+F10' : undefined} onClick={() => onOpen(page)}>
          {page === 'downloads'
            ? <DownloadCountIcon owners={[owner]} target><Icon size={25} aria-hidden="true" /></DownloadCountIcon>
            : page === 'lounge' ? <LoungeIcon unread={loungeUnread} />
            : count > 0 ? <UnreadNavigationIcon unread={count}><Icon size={25} /></UnreadNavigationIcon>
            : <Icon size={25} aria-hidden="true" />}
          <span>{name}</span>
          <ChevronRight className="discovery-chevron" size={20} aria-hidden="true" />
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
