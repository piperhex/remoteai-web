import { LoungeAttachment } from './LoungeAttachment';
import { displayText as t } from '../localization/messages';
import type { LoungeMessage } from './types';
import type { PreviewLoungeImage } from './imageGallery';
import { LoungeReplyPreview } from './LoungeReplyPreview';
import { LoungeMessageMenu, type LoungeMessageMenuActions } from './LoungeMessageMenu';
import { LoungeDeliveryStatus } from './LoungeDeliveryStatus';
import type { LoungeController } from './controller';
import type { LoungeReply } from './reply';
import { useGroupReadObserver } from './useGroupReadObserver';
import { LoungeMessageText } from './LoungeMessageText';

export function LoungeMessageBody({ message, preview, onImageLoad, actions, controller, locate, mobile,
  showDelivery = true, history = false }: {
  message: LoungeMessage; preview: PreviewLoungeImage; onImageLoad?: () => void;
  actions?: LoungeMessageMenuActions;
  mobile?: boolean;
  showDelivery?: boolean;
  history?: boolean;
  controller?: LoungeController; locate?: (reference: LoungeReply) => void;
}) {
  const bubbleRef = useGroupReadObserver({ message, controller, history });
  const hasFiles = message.attachments?.some(file => file.kind === 'file');
  const hasMobileImages = mobile && !hasFiles && message.attachments?.some(file => file.kind === 'image');
  const imageOnly = !message.text.trim() && (message.images.length > 0 || hasMobileImages) && !message.reply;
  const bubble = <div ref={bubbleRef}
    className={`lounge-bubble${imageOnly ? ' image-only' : ''}${hasFiles ? ' has-files' : ''}`}
    tabIndex={actions ? 0 : undefined}>
    {message.reply && <LoungeReplyPreview reply={message.reply} controller={controller} locate={locate} />}
    {message.text && <LoungeMessageText text={message.text} />}
    {controller && message.attachments?.map(file => <LoungeAttachment key={file.id} file={file} message={message}
      controller={controller} preview={uri => preview({ message, slot: file.id, uri })}
      onLoad={onImageLoad} mobile={mobile} />)}
    {message.images.map((source, index) => <button type="button" key={index}
      className="lounge-image" aria-label={t('client.lounge.previewImage')}
      onClick={() => preview({ message, slot: index, uri: source })}>
      <img src={source} alt={t('client.lounge.image')} onLoad={onImageLoad} />
    </button>)}
  </div>;
  return <>{actions ? <LoungeMessageMenu mobile={mobile} controller={controller} message={message} {...actions}>
    {bubble}</LoungeMessageMenu> : bubble}
    {showDelivery && <LoungeDeliveryStatus delivery={message.delivery} message={message} controller={controller} />}</>;
}
