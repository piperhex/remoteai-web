import { Progress, Typography, theme } from 'antd';
import { uiText } from '../localization/uiText';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import { creditDisplay, quotaDisplay } from './antigravityQuota';
import type { AntigravityQuota, AntigravityUsage } from './antigravityAccounts';
import styles from './AntigravityUsage.module.css';

export type AntigravityWindow = '5h' | 'weekly';

function QuotaValue({ quota }: { quota: AntigravityQuota }) {
  const language = useGuiLanguage();
  const { token } = theme.useToken();
  const value = quota.remainingPercent;
  const strokes = {
    danger: token.colorError, warning: token.colorWarning,
    good: `var(--green, var(--app-accent, ${token.colorPrimary}))`,
  };
  const { label, resets, tone } = quotaDisplay(quota, language);
  return <div className={styles.quota}>
    <div className={styles.line}><strong>{quota.name}</strong>
      <span>{label}</span>
    </div>
    {value != null && <Progress percent={value} showInfo={false} size="small"
      strokeColor={strokes[tone]} />}
    {resets && <Typography.Text type="secondary">{resets}</Typography.Text>}
  </div>;
}

export function AntigravityWindowUsage({ usage, window }: { usage?: AntigravityUsage; window: AntigravityWindow }) {
  const quotas = usage?.windows.filter(quota => quota.window === window);
  return quotas?.length ? <div className={styles.list}>{quotas.map(quota =>
    <QuotaValue key={quota.name} quota={quota} />)}</div> : <>—</>;
}

export function AntigravityCredits({ usage }: { usage?: AntigravityUsage }) {
  if (!usage?.credits.length) return <>—</>;
  return <div className={styles.list}>{creditDisplay(usage.credits).map(credit =>
    <span key={credit.kind}>{credit.label}</span>)}</div>;
}

export function AntigravityUsageDetails({ usage, includeWindows = false }: {
  usage?: AntigravityUsage; includeWindows?: boolean;
}) {
  const models = <div className={styles.list}>
    {usage?.models.map(quota => <QuotaValue key={quota.name} quota={quota} />)}
  </div>;
  return <div className={styles.details}>
    {includeWindows && (['5h', 'weekly'] as const).map(window => <section key={window}>
      <strong>{uiText(window === '5h'
        ? 'client.accounts.primaryUsageWindow' : 'client.accounts.secondaryUsageWindow')}</strong>
      <AntigravityWindowUsage usage={usage} window={window} />
    </section>)}
    {Boolean(usage?.models.length) && (includeWindows
      ? <details><summary>{uiText('client.shared.model')}</summary>{models}</details>
      : <section><strong>{uiText('client.shared.model')}</strong>{models}</section>)}
    {includeWindows && Boolean(usage?.credits.length) && <section>
      <strong>{uiText('client.chat.accountCredits')}</strong><AntigravityCredits usage={usage} />
    </section>}
  </div>;
}
