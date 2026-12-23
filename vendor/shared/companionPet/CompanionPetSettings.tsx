import { lazy, Suspense, useId, useState } from 'react';
import { Switch } from 'antd';
import { BrowserPetShortcutSetting } from './BrowserPetShortcutSetting';
import { PetReminderSettings } from './PetReminderSettings';
import { setCompanionPetEnabled, useCompanionPetEnabled, setCompanionPetUsageEnabled, useCompanionPetUsageEnabled }
  from './preferences';
import './petDisplaySettings.css';
import type { CompanionPetTranslate } from './types';

const SkinSettings = lazy(() => import('./SkinSettings'));

export function CompanionPetSettings({ t, browserShortcut = false }: {
  t: CompanionPetTranslate; browserShortcut?: boolean;
}) {
  const enabled = useCompanionPetEnabled();
  const id = useId();
  const usageId = useId();
  const showUsage = useCompanionPetUsageEnabled();
  const [saveError, setSaveError] = useState(false);
  return <div className="companion-pet-settings">
    <div className="companion-pet-settings-row">
      <div className="companion-pet-field">
        <label htmlFor={id}>{t('companionPet.enabled')}</label>
        <Switch size="small" id={id} checked={enabled} onChange={next => setSaveError(!setCompanionPetEnabled(next))} />
      </div>
      {enabled && <div className="companion-pet-field">
        <label htmlFor={usageId}>{t('companionPet.usageEnabled')}</label>
        <Switch size="small" id={usageId} checked={showUsage}
          onChange={next => setSaveError(!setCompanionPetUsageEnabled(next))} />
      </div>}
    </div>
    {enabled && <PetReminderSettings t={t} />}
    {browserShortcut && <BrowserPetShortcutSetting t={t} />}
    {saveError && <p role="alert">{t('companionPet.storageError')}</p>}
    {enabled && <Suspense fallback={<p role="status">{t('companionPet.loading')}</p>}>
      <SkinSettings t={t} />
    </Suspense>}
  </div>;
}
