import { type CSSProperties, type ReactNode } from 'react';
import { Archive, ChevronLeft, FilePenLine, Folder, Inbox, LoaderCircle, Mail, Plus, Send, Trash2 } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { getInterfaceLanguage } from '../localization/interfaceLanguage';
import { formatMailDate, mailTones, type MailTone } from './presentation';
import welcomeEnvelope from './welcome-envelope.webp';

export function MailAvatar({ initial, tone, square, children }: {
  initial?: string; tone: MailTone; square?: boolean; children?: ReactNode;
}) {
  const { light, dark } = mailTones[tone];
  const colors = { '--avatar-light': light[0], '--avatar-ink': light[1],
    '--avatar-dark': dark[0], '--avatar-dark-ink': dark[1] } as CSSProperties;
  return <span className={'mail-avatar' + (square ? ' is-square' : '')} aria-hidden="true" style={colors}>
    {children || initial || <Mail size={16} />}</span>;
}

export function MailButton({ label, children, action, disabled, loading }: {
  label: string; children: ReactNode; action: () => void; disabled?: boolean; loading?: boolean;
}) {
  return <button className="mail-icon" type="button" aria-label={label} title={label} disabled={disabled || loading}
    aria-busy={loading || undefined} onClick={action}>
    {loading ? <LoaderCircle size={16} aria-hidden="true" /> : children}
  </button>;
}

export function MailHeading({ title, back, actions, nested, busy }: {
  title: ReactNode; back?: () => void; actions?: ReactNode; nested?: boolean; busy?: boolean;
}) {
  return <header className="mail-heading">
    {back && <MailButton label={t(nested ? 'client.mail.back' : 'client.discovery.back')} action={back}
      disabled={nested && busy}><ChevronLeft size={20} /></MailButton>}
    <h1>{title}</h1>{actions && <div className="mail-heading-actions">{actions}</div>}
  </header>;
}

export function MailWelcome({ action, signedOut }: { action: () => void; signedOut?: boolean }) {
  return <div className="mail-welcome">
    <div className="mail-welcome-card">
      <div className="mail-art"><img src={welcomeEnvelope} alt="" draggable={false} /></div>
      <div className="mail-welcome-copy">
        <h2>{t('client.mail.emptyTitle')}</h2><p>{t(signedOut ? 'client.mail.signIn' : 'client.mail.emptyHint')}</p>
        <button className="mail-primary" type="button" onClick={action}>
          {signedOut ? <Mail size={17} /> : <Plus size={17} />}
          {t(signedOut ? 'client.app.signIn' : 'client.mail.addAccount')}</button>
      </div>
    </div>
  </div>;
}

export function mailDate(value: string, compact = false) {
  return formatMailDate(value, getInterfaceLanguage(), compact ? 'compact' : 'full');
}

const folderIcons = { inbox: Inbox, sent: Send, drafts: FilePenLine, trash: Trash2, archive: Archive };
export function MailFolderIcon({ id }: { id: string }) {
  const key = id.toLowerCase().split('/').pop() ?? '';
  const Icon = Object.prototype.hasOwnProperty.call(folderIcons, key)
    ? folderIcons[key as keyof typeof folderIcons] : Folder;
  return <Icon size={17} strokeWidth={1.7} aria-hidden="true" />;
}
