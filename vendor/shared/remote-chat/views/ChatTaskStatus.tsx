import { displayError, displayText, t, useLanguage } from '../../localization/browserClient';
import { chatNotices } from '../taskStatus';
import type { ChatState } from './types';

export function ChatTaskStatus({ state, error = '' }: { state?: ChatState; error?: string }) {
  useLanguage();
  const { status, error: message } = chatNotices(state, error);
  const showStatus = status || state?.notificationError;
  if (!showStatus && !message) return null;
  return <>
    {showStatus && <div role="status" className="chat-task-status">
      {status && <div>
        <strong>{displayText(status.label)}</strong><div className="chat-muted">{displayText(status.detail)}</div>
      </div>}
      {state?.notificationError && <div role="alert">
        {t('client.chatReliability.someAlertsCouldNotBeSavedCheckFreeSpaceOn')}</div>}
    </div>}
    {message && <p role="alert" className="chat-error">{displayError(message)}</p>}
  </>;
}
