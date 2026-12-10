import { useEffect, useRef, type RefObject } from 'react';
import type { MailboxState } from './useMailbox';

const PRELOAD_DISTANCE = 140;

export function useMailPagination(mail: MailboxState, list: RefObject<HTMLDivElement>) {
  const end = useRef<HTMLButtonElement>(null);
  const eligible = !!mail.next && !mail.busy && !mail.error;
  useEffect(() => {
    if (!eligible || !end.current || !list.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void mail.more();
    }, { root: list.current, rootMargin: `0px 0px ${PRELOAD_DISTANCE}px` });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [eligible, list, mail.next, mail.messages.length, mail.more, mail.accountId, mail.folderId, mail.query]);
  const onScroll = () => {
    const viewport = list.current;
    if (!eligible || !viewport) return;
    const remaining = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    if (remaining <= PRELOAD_DISTANCE) void mail.more();
  };
  return { end, onScroll };
}
