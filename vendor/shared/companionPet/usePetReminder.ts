import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { DEFAULT_REMINDER_MESSAGE, usePetReminderSettings } from './preferences';
import { schedulePetReminders } from './reminderSchedule';

const DISPLAY_MS = 30_000;
const LEAVE_DELAY_MS = 350;
type Display = 'full' | 'bell' | 'preview';
interface Reminder { display: Display; message: string }

function usePreviewBoundary(previewing: boolean, collapse: () => void) {
  const timeout = useRef<number>();
  const cancel = () => window.clearTimeout(timeout.current);
  useEffect(() => () => window.clearTimeout(timeout.current), [previewing]);
  const leave = (event: PointerEvent<HTMLDivElement>) => {
    if (!previewing || event.pointerType === 'touch') return;
    const pet = event.currentTarget;
    cancel();
    // The detached panel can be a few pixels away from the pet. Allow crossing the gap.
    timeout.current = window.setTimeout(() => {
      if (!pet.querySelector('.companion-pet-reminder-bell:focus-visible, .companion-pet-reminder:focus-visible')) {
        collapse();
      }
    }, LEAVE_DELAY_MS);
  };
  return { onPointerEnter: cancel, onPointerLeave: leave };
}

export function usePetReminder(expanded: boolean) {
  const { enabled, minutes, message } = usePetReminderSettings();
  const [reminder, setReminder] = useState<Reminder>();
  const current = useRef({ expanded, message });
  const schedule = useRef<ReturnType<typeof schedulePetReminders>>();

  useLayoutEffect(() => {
    current.current = { expanded, message };
  }, [expanded, message]);

  useLayoutEffect(() => {
    setReminder(undefined);
    if (!enabled) return;
    const timer = schedulePetReminders(minutes, {
      ready: () => !current.current.expanded,
      // Capture the message when shown, including changes made while delivery was deferred.
      show: () => setReminder({
        display: 'full', message: current.current.message.trim() || DEFAULT_REMINDER_MESSAGE,
      }),
      clear: () => setReminder(undefined),
    });
    schedule.current = timer;
    return () => { timer.stop(); schedule.current = undefined; };
  }, [enabled, minutes]);

  useEffect(() => {
    if (reminder?.display !== 'full') return;
    const timer = window.setTimeout(() => setReminder(previous =>
      previous === reminder ? { ...reminder, display: 'bell' } : previous), DISPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [reminder]);

  const collapse = () => setReminder(previous =>
    previous?.display === 'preview' ? { ...previous, display: 'bell' } : previous);
  useEffect(() => {
    if (!expanded) schedule.current?.resume();
    else collapse();
  }, [expanded]);

  const boundary = usePreviewBoundary(reminder?.display === 'preview', collapse);
  return {
    boundary,
    visible: enabled && !expanded && (reminder?.display === 'full' || reminder?.display === 'preview'),
    bell: enabled && !expanded && (reminder?.display === 'bell' || reminder?.display === 'preview'),
    message: reminder?.message,
    preview: () => setReminder(previous =>
      previous?.display === 'bell' ? { ...previous, display: 'preview' } : previous),
    collapse,
    dismiss: () => setReminder(undefined),
  };
}
