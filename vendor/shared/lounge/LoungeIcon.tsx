import { MessagesSquare } from 'lucide-react';
import type { ReactNode } from 'react';
import './lounge.css';

export function UnreadNavigationIcon({ unread = 0, children }: { unread?: number; children: ReactNode }) {
  return <span className="lounge-nav-icon">{children}
    {unread > 0 && <span className="lounge-nav-badge">{unread > 99 ? '99+' : unread}</span>}
  </span>;
}

export function LoungeIcon({ unread }: { unread?: number }) {
  return <UnreadNavigationIcon unread={unread}><MessagesSquare size={19} /></UnreadNavigationIcon>;
}
