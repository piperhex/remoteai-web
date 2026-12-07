import { useEffect } from 'react';
import { toggleCompanionPet, usePetShortcut } from './preferences';

export function petShortcutFromEvent(event: KeyboardEvent) {
  if (event.isComposing || event.getModifierState('AltGraph') || !(event.ctrlKey || event.altKey || event.metaKey)) {
    return null;
  }
  if (!/^(Key[A-Z]|Digit[0-9]|F(?:[1-9]|1[0-9]|2[0-4]))$/.test(event.code)) return null;
  const modifiers = [event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', event.metaKey && 'Meta'];
  return [...modifiers.filter(Boolean), event.code].join('+');
}

export function useBrowserPetShortcut(active: boolean) {
  const shortcut = usePetShortcut();
  useEffect(() => {
    if (!active || !shortcut) return;
    const pressed = (event: KeyboardEvent) => {
      if (event.defaultPrevented || petShortcutFromEvent(event) !== shortcut) return;
      event.preventDefault();
      if (!event.repeat) toggleCompanionPet();
    };
    window.addEventListener('keydown', pressed);
    return () => window.removeEventListener('keydown', pressed);
  }, [active, shortcut]);
}
