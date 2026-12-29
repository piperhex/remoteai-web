import { useId } from 'react';
import type { AntigravityManagement } from '../../../../shared/accounts/useAntigravityAccounts';
import { useAntigravityReauthorization } from '../../../../shared/accounts/useAntigravityLogin';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { uiText } from '../../../../shared/localization/uiText';
import { openExternalUrl } from '../../../../shared/platform/openExternalUrl';
import { maskEmail } from './formatters';

function Reauthorize({ manager, id }: { manager: AntigravityManagement; id: string }) {
  const input = useId();
  const auth = useAntigravityReauthorization(manager, id, openExternalUrl);
  const close = () => { if (!auth.busy) auth.close(); };
  return <AdaptiveSheet open presentation="bottom" className="account-phone-sheet"
    title={uiText('client.antigravity.title')} onClose={close} onBack={close}>
    <div className="account-sheet-form" onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <span>{uiText('client.antigravity.signInHint')}</span>
      {auth.url && <>
        <button type="button" className="link" onClick={() => void auth.open()}>
          {uiText('client.officialAccounts.openBrowser')}</button>
        <button type="button" className="muted" aria-expanded={auth.showLink} onClick={auth.toggleLink}>
          {uiText('client.officialAccounts.authorizationLink')}</button>
        {auth.showLink && <span className="account-authorization-link">{auth.url}</span>}
        <label htmlFor={input}>{uiText('client.antigravity.callback')}</label>
        <textarea rows={3} id={input} autoComplete="off" autoCapitalize="none" spellCheck={false}
          value={auth.callback} onChange={event => auth.setCallback(event.target.value)}
          disabled={auth.busy} aria-describedby={input + '-hint'} />
        <span id={input + '-hint'} className="muted">{uiText('client.antigravity.callbackHint')}</span>
      </>}
      {auth.error && <span role="alert">{auth.error}</span>}
      <div className="account-sheet-actions">
        {auth.url && <button type="button" disabled={auth.busy} onClick={auth.start}>
          {uiText('client.officialAccounts.reauthorize')}</button>}
        <button type="button" className="primary" aria-busy={auth.busy}
          disabled={auth.busy || (!!auth.url && !auth.callback.trim())}
          onClick={() => auth.url ? void auth.submit() : auth.start()}>
          {uiText(auth.url ? 'client.officialAccounts.save' : 'client.antigravity.signIn')}</button>
      </div>
    </div>
  </AdaptiveSheet>;
}

export function AntigravityPhoneDialogs({ manager, privateMode }: {
  manager: AntigravityManagement; privateMode: boolean;
}) {
  const { dialog } = manager;
  const account = manager.accounts.find(item => item.id === dialog?.id);
  if (!manager.ready || !dialog || !account) return null;
  if (dialog.kind === 'login') return <Reauthorize manager={manager} id={account.id} key={account.id} />;
  const close = () => manager.setDialog(undefined);
  return <AdaptiveSheet open presentation="bottom" className="account-phone-sheet"
    title={uiText('client.officialAccounts.remove')} onClose={close} onBack={close}
    subtitle={privateMode ? maskEmail(account.email) : account.email}>
    <div className="account-sheet-form" onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <span>{uiText('client.antigravity.removeHint')}</span>
      <div className="account-sheet-actions">
        <button type="button" autoFocus onClick={close}>{uiText('client.officialAccounts.cancel')}</button>
        <button type="button" className="danger" disabled={account.active || manager.busy}
          onClick={() => { close(); void manager.perform('delete', account.id); }}>
          {uiText('client.officialAccounts.remove')}</button>
      </div>
    </div>
  </AdaptiveSheet>;
}
