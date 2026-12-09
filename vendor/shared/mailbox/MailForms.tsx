import { useState, type FormEvent } from 'react';
import { ArrowUpRight, Send } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { isOAuthProvider, providerLabels, type MailProvider } from './client';
import type { MailboxState } from './useMailbox';
import { MailChoice } from './MailChoice';

export function ConnectMail({ mail, openUrl, onDone }: {
  mail: MailboxState; openUrl: (url: string) => Promise<void>; onDone: () => void;
}) {
  const [provider, setProvider] = useState<MailProvider | ''>(mail.providers[0] ?? '');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [reopenError, setReopenError] = useState(false);
  const oauth = provider && isOAuthProvider(provider);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!provider) return;
    const connected = mail.oauthPending ? await mail.finishOAuth(code) : await mail.connect(provider, email, code);
    if (connected) onDone();
  };
  return <form className="mail-form" onSubmit={submit}>
    <fieldset disabled={mail.busy}>
      <div className="mail-field">{t('client.mail.chooseProvider')}
        <MailChoice label={t('client.mail.chooseProvider')} options={mail.providers.map(id => ({ id, name: t(providerLabels[id]) }))}
          value={provider} disabled={mail.oauthPending || mail.busy}
          change={id => { setProvider(id); setCode(''); mail.clearError(); }} /></div>
      <label>{t('client.mail.email')}<input required type="email" value={email} autoComplete="email"
        disabled={mail.oauthPending} onChange={event => setEmail(event.target.value)} /></label>
      {provider && (!oauth || mail.oauthPending) && <label>{t(mail.oauthPending ? 'client.mail.confirmationCode'
        : 'client.mail.authorizationCode')}<input required value={code} type={oauth ? 'text' : 'password'}
          autoComplete={oauth ? 'one-time-code' : 'off'} onChange={event => setCode(event.target.value)} /></label>}
      {mail.oauthPending && <><p>{t('client.mail.awaitingAuthorization')}</p>
        <button type="button" className="mail-link" onClick={() => {
          setReopenError(false); void openUrl(mail.authorizationUrl).catch(() => setReopenError(true));
        }}>
          {t('client.mail.continueConnection')}<ArrowUpRight size={15} /></button></>}
      {reopenError && <p role="alert">{t('client.mail.failed')}</p>}
      {provider && !oauth && <p>{t('client.mail.authorizationHelp')}</p>}
      <p>{t('client.mail.credentialPrivacy')}</p>
      {provider ? <button className="mail-primary" type="submit"
        disabled={!email.trim() || (!oauth || mail.oauthPending) && !code.trim()}>{t(mail.oauthPending
        ? 'client.mail.finishConnection' : oauth ? 'client.mail.continueConnection' : 'client.mail.connect')}</button>
        : <p role="status">{t('client.mail.noProviders')}</p>}
    </fieldset>
  </form>;
}

export function ComposeMail({ mail, recipient, initialSubject, inReplyTo, onSent }: {
  mail: MailboxState; recipient: string; initialSubject: string; inReplyTo?: string; onSent: () => void;
}) {
  const [to, setTo] = useState(recipient);
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await mail.send(to, subject, body, inReplyTo)) onSent();
  };
  return <form className="mail-form" onSubmit={submit}><fieldset disabled={mail.busy}>
    <label>{t('client.mail.to')}<input value={to} required inputMode="email" autoFocus={!recipient}
      onChange={event => setTo(event.target.value)} /></label>
    <label>{t('client.mail.subject')}<input value={subject} onChange={event => setSubject(event.target.value)} /></label>
    <label>{t('client.mail.body')}<textarea rows={9} value={body} required autoFocus={!!recipient}
      onChange={event => setBody(event.target.value)} /></label>
    <button className="mail-primary" type="submit" disabled={!to.trim() || !body.trim()}>
      <Send size={16} />{t('client.mail.send')}</button>
  </fieldset></form>;
}
