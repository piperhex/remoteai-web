import { useContext } from 'react';
import { ChevronLeft } from 'lucide-react';
import { BrowserNavigationContext } from '../../../../shared/browser/BrowserNavigationProvider';
import { BrowserPortMappingChoices } from '../../../../shared/browser/BrowserPortMappings';
import { t, useLanguage } from '../../../../shared/localization/browserClient';
import { useMobilePageThemeColor } from '../theme/useMobilePageThemeColor';

/** Standalone browsers can open available addresses but cannot bind local TCP or UDP listeners. */
export function PortMappingsPage({ onBack }: { onBack: () => void }) {
  const language = useLanguage();
  const navigation = useContext(BrowserNavigationContext);
  useMobilePageThemeColor('#f8fafc');
  return <section className="discovery-mappings" aria-labelledby="mappings-title">
    <header>
      <button type="button" className="discovery-back" aria-label={t('client.discovery.back')} onClick={onBack}>
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <h1 id="mappings-title">{t('client.portForwarding.portMapping')}</h1>
    </header>
    <div className="discovery-mapping-choices">
      <BrowserPortMappingChoices language={language} visit={url => navigation?.openWebsite(url, { resolved: true })} />
    </div>
  </section>;
}
