import { useEffect, useId, useState } from 'react';
import { Input, Switch } from 'antd';
import { uiText } from '../localization/uiText';
import {
  DEFAULT_REMINDER_MESSAGE, MAX_REMINDER_LENGTH, MAX_REMINDER_MINUTES,
  updatePetReminder, usePetReminderSettings, validReminderMinutes,
} from './preferences';
import type { CompanionPetTranslate } from './types';

const INPUT_DELAY_MS = 800;

function ReminderInterval({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const invalid = draft !== undefined && !validReminderMinutes(Number(draft));
  const commit = () => {
    if (draft !== undefined && !invalid && Number(draft) !== minutes) onChange(Number(draft));
    setDraft(undefined);
  };
  useEffect(() => {
    if (draft === undefined || invalid) return;
    const timer = window.setTimeout(commit, INPUT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [draft, invalid, minutes, onChange]);
  return <div>
    <div className="companion-pet-field">
      <span>{uiText('client.scheduledTasks.every')}</span>
      <Input className="companion-pet-interval" type="number" min={1} max={MAX_REMINDER_MINUTES}
        aria-label={uiText('client.scheduledTasks.intervalInMinutes')} aria-invalid={invalid}
        aria-describedby={invalid ? id : undefined} status={invalid ? 'error' : undefined}
        value={draft ?? minutes} onChange={event => setDraft(event.target.value)}
        onBlur={commit} onKeyDown={event => {
          if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
        }} />
      <span>{uiText('client.composer.minutes')}</span>
    </div>
    {invalid && <p id={id} role="alert">
      {uiText('client.settings.enterAWholeNumberFrom1To1440Minutes')}
    </p>}
  </div>;
}

export function PetReminderSettings({ t }: { t: CompanionPetTranslate }) {
  const { enabled, minutes, message } = usePetReminderSettings();
  const id = useId();
  const [saveError, setSaveError] = useState(false);
  const save = (changes: Parameters<typeof updatePetReminder>[0]) => setSaveError(!updatePetReminder(changes));
  return <div>
    <div className="companion-pet-settings-row">
      <div className="companion-pet-field">
        <label htmlFor={id}>{uiText('client.configLabels.timeReminders')}</label>
        <Switch id={id} size="small" checked={enabled} onChange={next => save({ enabled: next })} />
      </div>
      {enabled && <>
        <ReminderInterval minutes={minutes} onChange={next => save({ minutes: next })} />
        <div className="companion-pet-field companion-pet-message">
          <label htmlFor={id + '-message'}>{uiText('client.shared.message')}</label>
          <Input id={id + '-message'} maxLength={MAX_REMINDER_LENGTH} placeholder={DEFAULT_REMINDER_MESSAGE}
            value={message} onChange={event => save({ message: event.target.value })} />
        </div>
      </>}
    </div>
    {saveError && <p role="alert">{t('companionPet.storageError')}</p>}
  </div>;
}
