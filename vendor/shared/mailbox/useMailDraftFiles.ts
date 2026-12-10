import { useCallback, useEffect, useRef, useState } from 'react';
import { displayText as t } from '../localization/messages';
import { canAttachMailFiles, formatMailAttachmentSize, MAIL_ATTACHMENT_LIMITS, type MailDraftAttachment } from './attachments';

async function encodeFile(file: File): Promise<MailDraftAttachment> {
  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onabort = reject;
    reader.onload = () => {
      const data = reader.result;
      if (typeof data !== 'string' || !data.includes(',')) { reject(Error('file-read')); return; }
      resolve(data.slice(data.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
  return { name: file.name, contentType: file.type || 'application/octet-stream', dataBase64 };
}

export function useMailDraftFiles() {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(true);
  const locked = useRef(false);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<'' | 'limit' | 'read'>('');
  const [preparing, setPreparing] = useState(false);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const add = (items: File[]) => {
    if (!canAttachMailFiles([...files, ...items])) { setError('limit'); return; }
    setFiles([...files, ...items]); setError('');
  };
  const remove = (index: number) => { setFiles(current => current.filter((_, i) => i !== index)); setError(''); };
  const submit = async (send: (files: MailDraftAttachment[]) => Promise<boolean>, onSent: () => void) => {
    if (locked.current) return;
    locked.current = true;
    setError(''); setPreparing(true);
    try {
      const encoded = await Promise.all(files.map(encodeFile));
      if (active.current && await send(encoded) && active.current) onSent();
    } catch { if (active.current) setError('read'); }
    finally { locked.current = false; if (active.current) setPreparing(false); }
  };
  const notice = error === 'limit' ? t('client.mail.attachmentLimit', {
    count: MAIL_ATTACHMENT_LIMITS.count, size: formatMailAttachmentSize(MAIL_ATTACHMENT_LIMITS.sendBytes),
  }) : error === 'read' ? t('client.mail.attachmentReadFailed') : '';
  return { input, files, add, remove, submit, notice, preparing, choose: useCallback(() => input.current?.click(), []) };
}
