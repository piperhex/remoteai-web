import { App, message } from 'antd';
import type { MessageTranslator } from '../../localization/messages';

export function useContextSaveNotice(translate: MessageTranslator) {
  const app = App.useApp();
  return () => {
    const notices = typeof app.message.success === 'function' ? app.message : message;
    void notices.success({
      key: 'context-capacity-saved',
      content: translate('client.chatSettings.context.saved'),
      style: { maxWidth: 400, marginInline: 'auto' },
    });
  };
}
