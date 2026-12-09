import { displayText as t } from '../localization/messages';
import type { MailAuthMethod } from './client';

const methodLabels = { oauth: 'client.mail.googleSignIn', appPassword: 'client.mail.useAppPassword' } as const;

export function MailSignInMethod({ methods, value, disabled, choose }: {
  methods: MailAuthMethod[]; value?: MailAuthMethod; disabled: boolean; choose: (method: MailAuthMethod) => void;
}) {
  if (methods.length < 2) return null;
  const label = t('client.mail.signInMethod');
  return <div className="mail-field">
    <h2>{label}</h2><div role="radiogroup" className="mail-auth-methods" aria-label={label}>
      {methods.map(method => <label key={method} className={value === method ? 'is-selected' : undefined}>
        <input type="radio" name="mail-sign-in-method" checked={method === value} disabled={disabled}
          onChange={() => choose(method)} /><span>{t(methodLabels[method])}</span>
      </label>)}
    </div>
  </div>;
}
