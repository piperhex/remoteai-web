import { useState } from 'react';
import { t } from '../../localization/browserClient';
import type { CliMessageEditor } from '../../cli-gui/sessionActions';
import { visibleUserContent } from '../../chat/conversationContext';
import { isMessageImage } from '../../conversation/messageEditContent';
import { MessageEditor } from '../../conversation/MessageEditor';
import { remoteMessageActions } from '../client/messageEdit';
import type { ChatController, ChatState, Item, Turn } from './types';
import { ChatMessage } from './ChatMessage';
import { ChatImage } from './ChatImage';
import { MessageEditInput } from './MessageEditInput';
import styles from '../../conversation/MessageEditor.module.less';

export function EditableChatMessage({ item, turn, state, controller, active, cliEditor }: {
  cliEditor?: CliMessageEditor;
  item: Item; turn: Turn; state: ChatState; controller: ChatController; active: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const { onEdit, onDelete, disabled, cwd } = remoteMessageActions({ state, editor: controller.messageEditor,
    cliEditor, active, turnId: turn.id, itemId: item.id, localEcho: Boolean(item.localEcho) });
  const parts = visibleUserContent(item.content ?? (item.text ? [item.text] : []));
  const text = parts.filter(part => part.type === 'text').map(part => part.text).join('\n');
  if (!editing || !onEdit) return <ChatMessage item={item} desktop onOpen={() => {}}
    onEdit={onEdit ? () => setEditing(true) : undefined} editDisabled={disabled} />;
  return <article className={`chat-user-message-wrap ${styles.editingMessage}`}>
    <div className={styles.bubble}>
      <MessageEditor text={text} images={parts.filter(isMessageImage)}
        skills={parts.flatMap(part => part.type === 'skill' && part.path
          ? [{ name: part.name ?? '', path: part.path }] : [])}
        disabled={disabled} active={active} onCancel={() => setEditing(false)}
        onSubmit={onEdit} onDelete={onDelete}
        renderInput={props => <MessageEditInput {...props} controller={controller} cwd={cwd} />}
        renderImage={(image, index) => <ChatImage source={image.url || image.path}
          description={t('client.conversation.imageAttachment', { value1: index + 1 })} />} />
    </div>
  </article>;
}
