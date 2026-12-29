import { useState } from 'react';
import { Button, Space } from 'antd';
import { MoreHorizontal } from 'lucide-react';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { useDesktopLayout } from '../../../../shared/layout/useDesktopLayout';
import { AntigravityUsageDetails } from '../../../../shared/accounts/AntigravityUsage';
import { antigravityMenu, type AntigravityManagement } from '../../../../shared/accounts/useAntigravityAccounts';
import {
  AntigravityAccountActions, AntigravityExternalButton,
} from '../../../../shared/accounts/AntigravityAccountActions';
import { antigravityExternalAction, antigravityPlan,
  type AntigravityAccount } from '../../../../shared/accounts/antigravityAccounts';
import { accountSourceLabel } from '../../../../shared/accounts/source';
import { uiText } from '../../../../shared/localization/uiText';
import { maskEmail } from './formatters';

function AccountActions({ email, account, manager }: {
  email: string; account: AntigravityAccount; manager: AntigravityManagement;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const label = uiText('client.app.moreActionsFor', { value1: email });
  if (useDesktopLayout()) return <AntigravityAccountActions manager={manager} account={account} label={label} />;
  return <Space size={6}>
    <AntigravityExternalButton manager={manager} account={account} />
    <Button size="small" aria-label={label} aria-expanded={open} disabled={!manager.ready || manager.busy}
      icon={<MoreHorizontal size={16} />} onClick={() => setOpen(true)} />
    <AdaptiveSheet open={open} className="account-phone-sheet account-menu-sheet" title={email} onClose={close}
      onBack={close} presentation="bottom">
      <div className="account-sheet-actions" onKeyDown={event => { if (event.key === 'Escape') close(); }}>
        {antigravityMenu(manager, account, close).map(item => <button key={item.key} type="button"
          autoFocus={item.key === 'refresh'} className={item.danger ? 'danger' : undefined}
          disabled={item.disabled || manager.busy}
          onClick={item.onClick}>{item.label}</button>)}
      </div>
    </AdaptiveSheet>
  </Space>;
}

export function AntigravityAccountCard({ account, privateMode, manager }: {
  account: AntigravityAccount; privateMode: boolean; manager: AntigravityManagement;
}) {
  const email = privateMode ? maskEmail(account.email) : account.email;
  const hint = antigravityExternalAction(account)?.hint;
  return <article className="account-row" data-account-source="antigravity">
    <div className="device-account-body">
      <div className="antigravity-account-header">
        <div className="account-row-identity device-account-identity">
          <span className="plan-badge">{antigravityPlan(account.plan)}</span><strong>{email}</strong>
          <small>{uiText('client.officialAccounts.source')}: {accountSourceLabel({
            accountSource: 'antigravity' })}</small>
        </div>
        <AccountActions manager={manager} account={account} email={email} />
      </div>
      {hint && <div className="antigravity-account-hint">{hint}</div>}
      <AntigravityUsageDetails usage={account.usage} includeWindows />
    </div>
  </article>;
}
