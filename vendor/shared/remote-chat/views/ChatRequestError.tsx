import { t, useLanguage } from '../../localization/browserClient';
import { CapacityErrorNotice } from '../../conversation/CapacityErrorNotice';
import { isModelCapacityError, modelUnavailableForAccount, proxyRequestInterrupted } from '../../conversation/requestError';
import { errorTime, requestErrorActions, requestErrorLabel, type TurnRequestError } from '../../conversation/turnRequestErrors';
import type { Turn } from './types';
import { StreamRetryButton } from '../../conversation/StreamRetryButton';
import { ChatRetryButton } from './ChatRetryButton';

/** Request failures are timeline entries, independent of collapsible work and turn summaries. */
export function ChatRequestError({ turn, record, onOpen, historical = false }: {
  turn: Turn; record: TurnRequestError; onOpen: () => void; historical?: boolean;
}) {
  useLanguage();
  const { retry, stream } = historical ? {} : requestErrorActions(turn, record);
  const time = errorTime(record);
  const action = retry ? <ChatRetryButton turnId={turn.id} /> : null;
  return <div data-request-error={record.id}>
    {isModelCapacityError(record.error) ? <CapacityErrorNotice action={action} time={time} stream={stream} />
      : <div className="chat-turn-error" data-interrupted={proxyRequestInterrupted(record.error) || undefined}
          data-model-unavailable={modelUnavailableForAccount(record.error) || undefined}>
        <span role="status">{t(requestErrorLabel(turn, record))} </span>
        <span className="chat-error-meta">
          {time && <time>{time} </time>}
          <span className="chat-error-actions">
            <button type="button" className="chat-error-notice" onClick={onOpen}>
              <u>{t('client.chat.viewErrorDetails')}</u></button>{action}{stream && <StreamRetryButton {...stream} />}
          </span>
        </span>
      </div>}
  </div>;
}
