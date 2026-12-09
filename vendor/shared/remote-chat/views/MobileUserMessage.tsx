import { ArrowUp, X } from 'lucide-react';
import { t, useLanguage } from '../../localization/browserClient';
import { itemImageSources } from '../../chat/imageSources';
import { messageReferences } from '../../chat/messageReferences';
import { useMobileMessageEdit, type MobileMessageProps } from '../client/mobileMessageEdit';
import { ChatImage } from './ChatImage';
import { ChatMessage } from './ChatMessage';
import { ChatMessageReferences } from './ChatMessageReferences';

export function MobileUserMessage(props: MobileMessageProps) {
  useLanguage();
  const edit = useMobileMessageEdit(props);
  if (!edit.draft || !edit.source) return <>
    <ChatMessage item={props.item} onOpen={() => {}} copyText={edit.copyText}
      onEdit={props.target && edit.start} editDisabled={edit.disabled} />
    {edit.loadFailed && <span role="alert">{t('client.chat.couldNotLoadSelectToRetry')}</span>}
  </>;
  const images = itemImageSources(edit.source);
  return <article className="chat-user-message-wrap">
    <div className="chat-user-message chat-mobile-message-editor">
      <ChatMessageReferences references={messageReferences(edit.source)} />
      <textarea autoFocus rows={3} value={edit.draft.text} disabled={edit.disabled}
        aria-label={t('client.conversation.editMessage')} onChange={event => edit.setText(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape' && !edit.pending) edit.cancel(); }} />
      {!!images.length && <div className="chat-sent-image-previews">
        {images.map((image, index) => <ChatImage key={index} source={image} />)}
      </div>}
    </div>
    <div className="chat-message-actions">
      <button type="button" className="chat-text-action" aria-label={t('client.workspaceActions.cancelEditing')}
        disabled={edit.pending} onClick={edit.cancel}><X size={16} /></button>
      <button type="button" className="chat-text-action" aria-label={t('client.conversation.sent')}
        disabled={edit.disabled || !edit.draft.text.trim()} onClick={edit.send}><ArrowUp size={16} /></button>
    </div>
  </article>;
}
