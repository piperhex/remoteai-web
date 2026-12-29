import { useEffect, useMemo, useState } from 'react';

const GROUP_GAP_MS = 5 * 60_000;
const DAYS_PER_WEEK = 7;

// Calendar days can be shorter or longer than 24 hours in the viewer's time zone.
function localMidnight(date: Date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime();
}

function fullDate(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

export function createLoungeTimeFormatter(locale: string, now: Date) {
  const today = localMidnight(now);
  const yesterday = localMidnight(now, -1);
  const mondayOffset = 1 - (now.getDay() || DAYS_PER_WEEK);
  const monday = localMidnight(now, mondayOffset);
  const nextMonday = localMidnight(now, mondayOffset + DAYS_PER_WEEK);
  const yesterdayLabel = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(-1, 'day');
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long' });
  const clock = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h12' });

  return (sentAt: string, previousSentAt?: string) => {
    const date = new Date(sentAt);
    if (!Number.isFinite(date.getTime())) return;
    const day = localMidnight(date);
    if (previousSentAt) {
      const previous = new Date(previousSentAt);
      if (date.getTime() - previous.getTime() <= GROUP_GAP_MS && day === localMidnight(previous)) return;
    }
    const time = clock.format(date);
    if (day === today) return time;
    if (day === yesterday) return `${yesterdayLabel} ${time}`;
    if (day >= monday && day < nextMonday) return `${weekday.format(date)} ${time}`;
    return `${fullDate(date)} ${time}`;
  };
}

export function useLoungeTimeFormatter(locale: string, active: boolean) {
  const [today, setToday] = useState(() => localMidnight(new Date()));
  useEffect(() => {
    if (!active) return;
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(localMidnight(now));
      timer = window.setTimeout(refresh, localMidnight(now, 1) - now.getTime());
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [active]);
  return useMemo(() => createLoungeTimeFormatter(locale, new Date(today)), [locale, today]);
}
