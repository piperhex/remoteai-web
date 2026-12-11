import { Check, Download, FileText, Paperclip, X } from 'lucide-react';
import { useRef, useState, type Ref } from 'react';
import { displayText as t } from '../localization/messages';
import { formatMailAttachmentSize, MAIL_ATTACHMENT_LIMITS } from './attachments';
import type { LocatedMailMessage, MailAttachment, MailAttachmentDownload } from './client';

function FileLabel({ name, size }: { name: string; size?: number }) {
  return <span className="mail-file-info"><strong title={name}>{name}</strong>
    {typeof size === 'number' && <small>{formatMailAttachmentSize(size)}</small>}</span>;
}

function ReceivedFile({ message, file, download }: {
  message: LocatedMailMessage; file: MailAttachment; download?: MailAttachmentDownload;
}) {
  const pending = useRef(false);
  const [state, setState] = useState<'idle' | 'pending' | 'queued' | 'failed'>('idle');
  const oversized = (file.size ?? 0) > MAIL_ATTACHMENT_LIMITS.downloadBytes;
  const start = async () => {
    if (!download || oversized || pending.current) return;
    pending.current = true;
    setState('pending');
    try { await download(message, file); setState('queued'); }
    catch { setState('failed'); }
    finally { pending.current = false; }
  };
  const label = t('client.mail.downloadAttachment', { name: file.name });
  return <li className="mail-file"><FileText size={18} aria-hidden="true" />
    <FileLabel name={file.name} size={file.size} />
    {download && <button type="button" className="mail-file-action" onClick={() => void start()}
      disabled={state === 'pending' || oversized} title={label} aria-label={label}>
      {state === 'queued' ? <Check size={16} /> : <Download size={16} />}</button>}
    {oversized && <small className="mail-file-status">{t('client.mail.attachmentDownloadLimit',
      { size: formatMailAttachmentSize(MAIL_ATTACHMENT_LIMITS.downloadBytes) })}</small>}
    {state === 'queued' && <small role="status" className="mail-file-status">{t('client.mail.attachmentQueued')}</small>}
    {state === 'failed' && <small role="alert" className="mail-file-status">{t('client.mail.attachmentDownloadFailed')}</small>}
  </li>;
}

export function MailAttachments({ message, download }: { message: LocatedMailMessage; download?: MailAttachmentDownload }) {
  if (!message.attachments?.length) return null;
  return <section className="mail-letter-files" aria-label={t('client.mail.attachments')}>
    <h3><Paperclip size={15} aria-hidden="true" />{t('client.mail.attachments')}</h3>
    <ul className="mail-files">{message.attachments.map(file =>
      <ReceivedFile key={file.id} message={message} file={file} download={download} />)}</ul>
  </section>;
}
export function DraftFileList({ files, remove }: { files: File[]; remove?: (index: number) => void }) {
  if (!files.length) return null;
  return <ul className="mail-files mail-draft-files" aria-label={t('client.mail.attachments')}>
    {files.map((file, index) => <li className="mail-file" key={index}>
      <FileText size={18} aria-hidden="true" /><FileLabel name={file.name} size={file.size} />
      {remove && <button className="mail-file-action" type="button" aria-label={t('client.mail.removeAttachment', { name: file.name })}
        title={t('client.mail.removeAttachment', { name: file.name })} onClick={() => remove(index)}><X size={16} /></button>}
    </li>)}</ul>;
}
export function AddMailFiles({ input, choose, add, disabled, iconOnly }: {
  input: Ref<HTMLInputElement>; choose: () => void; add: (items: File[]) => void; disabled?: boolean; iconOnly?: boolean;
}) {
  const label = t('client.mail.addAttachments');
  return <><input ref={input} type="file" hidden multiple disabled={disabled} onChange={event => {
    const items = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (items.length) add(items);
  }} /><button type="button" className={iconOnly ? 'mail-icon' : 'mail-secondary mail-add-file'}
    aria-label={label} title={iconOnly ? label : undefined} onClick={choose} disabled={disabled}>
    <Paperclip size={iconOnly ? 21 : 16} aria-hidden="true" />{!iconOnly && label}</button></>;
}
