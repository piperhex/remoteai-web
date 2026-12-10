import { Modal } from 'antd';
import { displayText as t } from '../localization/messages';
import { DraftFileList } from './MailAttachments';
import { MailMessageBody } from './MailMessageBody';

interface PreviewProps {
  subject: string;
  from?: string;
  to: string;
  body: string;
  html?: string;
  files: File[];
  openUrl: (url: string) => Promise<void>;
  handleAuxClick?: boolean;
  close: () => void;
}

export function MailDraftPreview({ subject, from, to, body, html, files, openUrl, handleAuxClick, close }: PreviewProps) {
  return <Modal open title={t('client.chat.preview')} onCancel={close} footer={null} width={720} centered
    className="mail-compose-preview" closable={{ 'aria-label': t('client.projectBrowser.close') }}>
    <article className="mailbox-page mail-draft-preview-body">
      <h2>{subject.trim() || t('client.mail.noSubject')}</h2>
      <dl>
        {from && <><dt>{t('client.mail.fromAccount')}</dt><dd>{from}</dd></>}
        {to && <><dt>{t('client.mail.to')}</dt><dd>{to}</dd></>}
      </dl>
      <MailMessageBody message={{ body, html }} openUrl={openUrl} handleAuxClick={handleAuxClick} />
      <DraftFileList files={files} />
    </article>
  </Modal>;
}
