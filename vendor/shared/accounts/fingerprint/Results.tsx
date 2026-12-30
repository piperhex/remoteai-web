import { Button, Popconfirm, Tag } from 'antd';
import { ChevronRight, RotateCw } from 'lucide-react';
import { guiLocale, uiText } from '../../localization/uiText';
import { failureCode, SAMPLE_LIMIT, type Failure, type Progress, type Result, type Target } from './protocol';
import styles from './Fingerprint.module.less';

export function failureMessage(failure: Failure) {
  const code = failureCode(failure);
  return code === 'reference'
    ? uiText('client.modelFingerprint.referenceError')
    : uiText(`client.modelFingerprint.${code}`);
}

export function ConfirmCheck({ targets, disabled, start, retry }: {
  targets: Target[]; disabled: boolean; start: (targets: Target[]) => void; retry?: boolean;
}) {
  const count = targets.length * SAMPLE_LIMIT;
  const title = uiText(retry ? 'client.modelFingerprint.retry' : 'client.modelFingerprint.start');
  return <Popconfirm title={uiText('client.modelFingerprint.confirm', { count })}
    styles={{ root: { maxWidth: 'min(400px, 90vw)' } }} disabled={disabled || !count}
    okText={title} onConfirm={() => { start(targets); }}>
    <Button disabled={disabled || !count} icon={retry && <RotateCw size={13} />}
      type={retry ? 'text' : 'primary'} size={retry ? 'small' : 'middle'}>{title}</Button>
  </Popconfirm>;
}

function percent(value: number) {
  const format = (fraction: number) => fraction.toLocaleString(guiLocale(),
    { style: 'percent', maximumFractionDigits: 1 });
  // Rounding a relative probability to 0% or 100% can imply certainty about the model.
  const step = 0.001;
  if (value < step) return `<${format(step)}`;
  if (value > 1 - step) return `>${format(1 - step)}`;
  return format(value);
}

function Metrics({ progress }: { progress: Progress }) {
  const { analysis, samples } = progress;
  return <details className={styles.metrics}>
    <summary><ChevronRight size={14} />{uiText('client.modelFingerprint.ranking')}</summary>
    {analysis && <ol>
      {analysis.candidates.map(candidate => <li key={candidate.model}>
        <div className={styles.candidate}>
          <span>{candidate.name}</span>
          <span>{uiText('client.modelFingerprint.score', { value: candidate.score.toFixed(3) })}</span>
          {candidate.probability !== null && <strong>{percent(candidate.probability)}</strong>}
        </div>
      </li>)}
    </ol>}
    {samples.map(({ count, expectedCount, failure }, index) => <div key={index}
      className={failure ? styles.failure : undefined}>
      {uiText('client.modelFingerprint.numbers', { index: index + 1, actual: count, expected: expectedCount })}
    </div>)}
    {analysis && <div>
      {uiText('client.modelFingerprint.reference', { date: analysis.referenceDate.slice(0, 10) })}
    </div>}
  </details>;
}

function status(progress?: Progress) {
  if (!progress) return uiText('client.modelFingerprint.next');
  if (progress.failure) return failureMessage(progress.failure);
  switch (progress.phase) {
    case 'running': return uiText('client.modelFingerprint.running');
    case 'cancelling': return uiText('client.modelFingerprint.cancelling');
    case 'cancelled': return uiText('client.modelFingerprint.cancelled');
    case 'failed': return uiText('client.modelFingerprint.interrupted');
    case 'complete': return uiText('client.modelFingerprint.insufficient');
  }
}

export function ResultCard({ result, name, disabled, start }: {
  result: Result; name: string; disabled: boolean; start: (targets: Target[]) => void;
}) {
  const { progress, target } = result;
  const best = progress?.analysis?.candidates[0];
  const valid = progress?.analysis?.usedSamples ?? progress?.samples.filter(sample => !sample.failure).length ?? 0;
  return <article className={styles.card}>
    <header>
      <div><strong>{name}</strong><div className={styles.muted}>{target.model}</div></div>
      <ConfirmCheck targets={[target]} start={start} disabled={disabled} retry />
    </header>
    {best ? <div className={styles.match}>
      <span className={styles.muted}>{uiText('client.modelFingerprint.closest')}</span>
      <strong>{best.name}</strong>
      <span><Tag bordered={false}>{best.family}</Tag>
        {best.probability !== null
          ? uiText('client.modelFingerprint.confidence', { value: percent(best.probability) })
          : uiText('client.modelFingerprint.score', { value: best.score.toFixed(3) })}
      </span>
    </div> : <div role="status" className={progress?.failure ? styles.failure : styles.muted}>{status(progress)}</div>}
    <div className={styles.samples}>
      {Array.from({ length: SAMPLE_LIMIT }, (_, index) => <i key={index}
        data-state={progress?.samples[index] ? (progress.samples[index].failure ? 'error' : 'done') : undefined} />)}
      <span>{uiText('client.modelFingerprint.samples', { count: valid })}</span>
    </div>
    {progress && progress.samples.length > 0 && <Metrics progress={progress} />}
  </article>;
}
