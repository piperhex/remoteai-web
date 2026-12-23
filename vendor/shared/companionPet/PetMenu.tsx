import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import { setCompanionPetEnabled, setCompanionPetUsageEnabled, useCompanionPetEnabled,
  updatePetReminder, usePetReminderSettings } from './preferences';
import { uiText } from '../localization/uiText';
import type { Language } from '../localization/language';
import type { CompanionPetTranslate } from './types';

export function PetMenu({ pinned, onClose, t, id, style, language }: {
  pinned: boolean; onClose: () => void; t: CompanionPetTranslate; id: string; style?: CSSProperties;
  language: Language;
}) {
  const enabled = useCompanionPetEnabled();
  const reminder = usePetReminderSettings();
  const first = useRef<HTMLButtonElement>(null);
  const [saveError, setSaveError] = useState(false);
  const finish = (saved: boolean) => { if (saved) onClose(); else setSaveError(true); };
  const items = [
    { label: t('companionPet.usageEnabled'), checked: pinned, setChecked: setCompanionPetUsageEnabled },
    { label: uiText('client.configLabels.timeReminders', {}, language), checked: reminder.enabled,
      setChecked: (next: boolean) => updatePetReminder({ enabled: next }) },
    { label: t('companionPet.enabled'), checked: enabled, setChecked: setCompanionPetEnabled },
  ] as const;
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return <div className="companion-pet-panel companion-pet-menu" role="menu" aria-label={t('companionPet.title')}
    id={id} style={style}>
    {items.map(({ label, checked, setChecked }, index) =>
      <button key={label} ref={index === 0 ? first : undefined} type="button" role="menuitemcheckbox"
        aria-checked={checked} onClick={() => finish(setChecked(!checked))}>
        <span className="companion-pet-menu-check" aria-hidden>{checked && <Check size="1em" />}</span>{label}
      </button>)}
    {saveError && <p role="alert">{t('companionPet.storageError')}</p>}
  </div>;
}
