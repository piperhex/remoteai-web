import { useEffect, useRef, type RefObject } from 'react';
import type { MailboxState } from './useMailbox';

export function useMailPagination(mail: MailboxState, list: RefObject<HTMLDivElement>, enabled: boolean) {
  const end = useRef<HTMLButtonElement>(null);
  const eligible = enabled && !!mail.next && !mail.busy && !mail.error;
  useEffect(() => {
    if (!eligible || !end.current || !list.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      void mail.more();
    }, { root: list.current, rootMargin: '0px 0px 140px' });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [eligible, list, mail.next, mail.messages.length, mail.more, mail.accountId, mail.folderId, mail.query]);
  return end;
}
