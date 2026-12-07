import { useId, useState, type KeyboardEvent } from 'react';
import { Button } from 'antd';
import { petShortcutFromEvent } from './browserShortcut';
import { setPetShortcut, usePetShortcut } from './preferences';
import type { CompanionPetTranslate } from './types';

export function BrowserPetShortcutSetting({ t }: { t: CompanionPetTranslate }) {
  const shortcut = usePetShortcut();
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<'invalid' | 'storage'>();
  const hintId = useId();
  const save = (next: string | null) => {
    setError(setPetShortcut(next) ? undefined : 'storage');
    setRecording(false);
  };
  const record = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording || event.key === 'Tab') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') { setRecording(false); setError(undefined); return; }
    if (event.repeat || ['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
    const next = petShortcutFromEvent(event.nativeEvent);
    if (next) save(next); else setError('invalid');
  };
  const label = shortcut?.replace(/Key([A-Z])|Digit([0-9])/g, '$1$2')
    .replace('Meta', /Mac/.test(navigator.platform) ? '⌘' : 'Win').split('+').join(' + ');
  return <div className="companion-pet-shortcut">
    <div className="companion-pet-actions">
      <span id={`${hintId}-label`}>{t('settings.sections.shortcuts.title')}</span>
      <Button size="small" aria-pressed={recording} aria-describedby={recording ? hintId : undefined}
        aria-labelledby={`${hintId}-label ${hintId}-binding`}
        onClick={() => { setRecording(!recording); setError(undefined); }}
        onKeyDown={record} onBlur={() => setRecording(false)}>
        <span id={`${hintId}-binding`}>{label || t('settings.shortcuts.unassigned')}</span>
      </Button>
      {shortcut && <Button size="small" onClick={() => save(null)}>{t('settings.shortcuts.clear')}</Button>}
    </div>
    {recording && <p id={hintId}>{t('settings.shortcuts.hint')}</p>}
    {error && <p role="alert">{t(error === 'invalid' ? 'settings.shortcuts.error.invalid' : 'companionPet.storageError')}</p>}
  </div>;
}
