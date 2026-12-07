import {
  BarChart3, ChevronLeft, ChevronRight, Coffee, Compass, Download, FolderOpen, Globe, Server, ShieldCheck, Terminal,
} from 'lucide-react';
import { discoveryEntries, type DiscoveryPage as DiscoveryDestination } from '../../../../shared/navigation/discovery';
import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { DownloadCountIcon } from '../../../../shared/downloads/DownloadCountIcon';
import { LoungeIcon } from '../../../../shared/lounge/LoungeIcon';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import './styles.css';

const entryIcons = {
  files: FolderOpen, lounge: Coffee, browser: Globe, devices: Server, ssh: Terminal, totp: ShieldCheck,
  downloads: Download, 'token-summary': BarChart3,
};

export function DiscoveryPage({ owner, loungeUnread = 0, onOpen }: {
  owner?: string;
  loungeUnread?: number;
  onOpen: (page: Exclude<DiscoveryDestination, 'port-mappings'>) => void;
}) {
  useLanguage();
  const desktop = useDesktopLayout();
  return <section className="discovery-page" aria-labelledby="discovery-title">
    <header className="discovery-header">
      {desktop && <Compass size={21} aria-hidden="true" />}
      <h1 id="discovery-title">{t('client.discovery.title')}</h1>
    </header>
    <div className="discovery-list">
      {discoveryEntries.filter(entry => entry.page !== 'port-mappings')
        .filter(entry => entry.page !== 'files' || !desktop)
        .filter(entry => entry.page !== 'browser' || desktop).map(entry => {
        const Icon = entryIcons[entry.page];
        return <button key={entry.page} type="button" className={`discovery-row discovery-${entry.page}`}
          onClick={() => onOpen(entry.page)}>
          {entry.page === 'downloads'
            ? <DownloadCountIcon owners={[owner]} target><Icon size={25} aria-hidden="true" /></DownloadCountIcon>
            : entry.page === 'lounge' ? <LoungeIcon unread={loungeUnread} /> : <Icon size={25} aria-hidden="true" />}
          <span>{t(entry.label)}</span>
          <ChevronRight className="discovery-chevron" size={20} aria-hidden="true" />
        </button>;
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
