import { useRetrySeconds } from './useRetrySeconds';
import { RotateCcw, X } from 'lucide-react';
import { useTurnRetry } from '../chat/TurnRetryContext';
import { uiText } from '../localization/uiText';
import { formatTurnDuration, SECOND_MS } from './turnTiming';
import styles from './RequestErrorNotice.module.less';

export function StreamRetryButton({ turnId, retryAtMs }: { turnId: string; retryAtMs: number }) {
  const action = useTurnRetry(turnId);
  const seconds = useRetrySeconds(retryAtMs);
  const retrying = seconds === 0 || action?.pending;
  const stop = uiText('client.composer.stopAutomaticRetries');
  const retry = <button type="button" className={styles.retryButton} disabled={!action || action.disabled || retrying}
    onClick={() => void action?.retry()} title={seconds > 0
      ? uiText('client.composer.retryingAutomaticallyInSeconds', { value1: seconds }) : undefined}>
    <RotateCcw size={14} aria-hidden="true" />
    {retrying ? uiText('client.chat.retrying') : uiText('client.terminal.retry')}
    {!retrying && <span>{formatTurnDuration(seconds * SECOND_MS)}</span>}
  </button>;
  if (!action?.cancel) return retry;
  return <span className={styles.connectionActions}>
    {retry}
    <button type="button" className={styles.retryButton} aria-label={stop} title={stop}
      disabled={action.disabled} onClick={() => void action.cancel?.()}>
      <X size={14} aria-hidden="true" />
    </button>
  </span>;
}
