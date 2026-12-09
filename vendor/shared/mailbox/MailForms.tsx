import { useState, type FormEvent } from 'react';
import { ArrowUpRight, CircleCheck, ExternalLink, Link2, LockKeyhole, Send } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { isOAuthProvider, providerLabels, type MailProvider } from './client';
import { MailAvatar } from './MailElements';
import { MailFromAccount } from './MailFromAccount';
import { providerMarks } from './presentation';
import { useDesktopLayout } from '../layout/useDesktopLayout';
import type { MailboxState } from './useMailbox';

function ProviderPicker({ providers, selected, disabled, choose }: {
  providers: MailProvider[]; selected: string; disabled: boolean; choose: (provider: MailProvider) => void;
}) {
  const label = t('client.mail.chooseProvider');
  return <div className="mail-field">
    <h2>{label}</h2><div className="mail-providers" role="radiogroup" aria-label={label}>
      {providers.map(id => <label className={'mail-provider' + (id === selected ? ' is-selected' : '')} key={id}>
        <input type="radio" name="mail-provider" value={id} disabled={disabled}
          checked={id === selected} onChange={() => choose(id)} />
        <MailAvatar {...providerMarks[id]} square />
        <strong>{t(providerLabels[id])}</strong>
        {id === selected && <CircleCheck className="mail-provider-check" size={15} />}
      </label>)}
    </div>
  </div>;
}

export function ConnectMail({ mail, openUrl, onDone }: {
  mail: MailboxState; openUrl: (url: string) => Promise<void>; onDone: () => void;
}) {
  const [provider, setProvider] = useState<MailProvider | ''>(mail.providers[0] ?? '');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [reopenError, setReopenError] = useState(false);
  const oauth = provider && isOAuthProvider(provider);
  const connectAction = oauth ? 'client.mail.continueConnection' : 'client.mail.connect';
  const action = mail.oauthPending ? 'client.mail.finishConnection' : connectAction;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!provider) return;
    const connected = mail.oauthPending ? await mail.finishOAuth(code) : await mail.connect(provider, email, code);
    if (connected) onDone();
  };
  return <div className="mail-editor-scroll"><form className="mail-form mail-connect" onSubmit={submit}>
    <fieldset disabled={mail.busy}>
      <ProviderPicker providers={mail.providers} selected={provider} disabled={mail.oauthPending || mail.busy}
        choose={id => { setProvider(id); setCode(''); mail.clearError(); }} />
      <label className="mail-field">{t('client.mail.email')}
        <input required type="email" value={email} autoComplete="email"
        disabled={mail.oauthPending} onChange={event => setEmail(event.target.value)} /></label>
      {provider && (!oauth || mail.oauthPending) && <label className="mail-field">{t(mail.oauthPending
        ? 'client.mail.confirmationCode' : 'client.mail.authorizationCode')}<input required value={code}
        type={oauth ? 'text' : 'password'} autoComplete={oauth ? 'one-time-code' : 'off'}
        onChange={event => setCode(event.target.value)} /></label>}
      {mail.oauthPending && <div className="mail-note"><p>{t('client.mail.awaitingAuthorization')}</p>
        <button type="button" className="mail-link" onClick={() => {
          setReopenError(false); void openUrl(mail.authorizationUrl).catch(() => setReopenError(true));
        }}>{t('client.mail.continueConnection')}<ArrowUpRight size={15} /></button></div>}
      {reopenError && <p className="mail-note" role="alert">{t('client.mail.failed')}</p>}
      {provider && !oauth && <p className="mail-note">{t('client.mail.authorizationHelp')}</p>}
      <div className="mail-privacy"><LockKeyhole size={16} /><p>{t('client.mail.credentialPrivacy')}</p></div>
      {provider ? <button className="mail-primary" type="submit"
        disabled={!email.trim() || (!oauth || mail.oauthPending) && !code.trim()}>
        {oauth ? <ExternalLink size={16} /> : <Link2 size={16} />}{t(action)}</button>
        : <p className="mail-note" role="status">{t('client.mail.noProviders')}</p>}
    </fieldset>
  </form></div>;
}

export function ComposeMail({ mail, recipient, initialSubject, inReplyTo, replyAccountId, onSent }: {
  mail: MailboxState; recipient: string; initialSubject: string; inReplyTo?: string;
  replyAccountId?: string; onSent: () => void;
}) {
  const [to, setTo] = useState(recipient);
  const desktop = useDesktopLayout();
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState('');
  const [from, setFrom] = useState(replyAccountId || mail.accountId || mail.accounts[0]?.id);
  const account = mail.accounts.find(item => item.id === from);
  const changeFrom = mail.allInboxes && !replyAccountId && mail.accounts.length > 1 ? setFrom : undefined;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (account && await mail.sendFrom(account.id, { to, subject, body, inReplyTo })) onSent();
  };
  return <div className="mail-editor-scroll"><form className="mail-form mail-draft" onSubmit={submit}>
    <fieldset disabled={mail.busy}>
      {account && <MailFromAccount accounts={mail.accounts} account={account}
        change={changeFrom} disabled={mail.busy} />}
      <label className="mail-line-field"><span>{t('client.mail.to')}</span><input value={to} required inputMode="email"
        autoFocus={desktop && !recipient} onChange={event => setTo(event.target.value)} /></label>
      <label className="mail-line-field mail-subject-field"><span>{t('client.mail.subject')}</span>
        <input value={subject} aria-label={t('client.mail.subject')}
          placeholder={desktop ? undefined : t('client.mail.subject')}
          onChange={event => setSubject(event.target.value)} /></label>
      <textarea aria-label={t('client.mail.body')} placeholder={t('client.mail.body')} value={body}
        required autoFocus={desktop && !!recipient} onChange={event => setBody(event.target.value)} />
      <footer><button className="mail-primary" type="submit" disabled={!account || !to.trim() || !body.trim()}>
        <Send size={16} />{t('client.mail.send')}</button></footer>
    </fieldset>
  </form></div>;
}
