import { useState, type FormEvent } from 'react';
import { ArrowUpRight, CircleCheck, ExternalLink, Link2, LockKeyhole } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import {
  DEFAULT_MAIL_SERVERS, isValidGmailAppPassword, isValidMailServers, mailCredentialGuides, providerLabels,
  type MailAuthMethod, type MailProvider,
} from './client';
import { MailAvatar } from './MailElements';
import { MailSignInMethod } from './MailSignInMethod';
import { MailServerFields } from './MailServerFields';
import { providerMarks } from './presentation';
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
  const [choice, setChoice] = useState<MailAuthMethod>();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [servers, setServers] = useState(DEFAULT_MAIL_SERVERS);
  const [reopenError, setReopenError] = useState(false);
  const methods = provider ? mail.providerMethods[provider] ?? [] : [];
  const method = choice && methods.includes(choice) ? choice : methods[0];
  const oauth = method === 'oauth';
  const gmailPassword = provider === 'gmail' && method === 'appPassword';
  const passwordLabel = provider === 'other' ? 'client.mail.customPassword' : 'client.mail.authorizationCode';
  const validCode = gmailPassword ? isValidGmailAppPassword(code) : !!code.trim();
  const guide = provider && mailCredentialGuides[provider];
  const ready = !!method && !!email.trim() && (provider !== 'other' || isValidMailServers(servers))
    && (oauth && !mail.oauthPending || validCode);
  const connectAction = oauth ? 'client.mail.continueConnection' : 'client.mail.connect';
  const action = mail.oauthPending ? 'client.mail.finishConnection' : connectAction;
  const clearCredential = () => { setCode(''); setReopenError(false); mail.clearError(); };
  const chooseProvider = (id: MailProvider) => { setProvider(id); setChoice(undefined); clearCredential(); };
  const chooseMethod = (id: MailAuthMethod) => { setChoice(id); clearCredential(); };
  const openLink = (url: string) => {
    setReopenError(false);
    void openUrl(url).catch(() => setReopenError(true));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!provider || !ready) return;
    const connected = mail.oauthPending ? await mail.finishOAuth(code)
      : await mail.connect(provider, email, code, { method, servers: provider === 'other' ? servers : undefined });
    if (connected) onDone();
  };
  return <div className="mail-editor-scroll"><form className="mail-form mail-connect" onSubmit={submit}>
    <fieldset disabled={mail.busy}>
      <ProviderPicker providers={mail.providers} selected={provider} disabled={mail.oauthPending || mail.busy}
        choose={chooseProvider} />
      <MailSignInMethod methods={methods} value={method} disabled={mail.oauthPending || mail.busy} choose={chooseMethod} />
      <label className="mail-field">{t('client.mail.email')}
        <input required type="email" value={email} autoComplete="email"
        disabled={mail.oauthPending} onChange={event => setEmail(event.target.value)} /></label>
      {provider === 'other' && <MailServerFields value={servers} change={setServers} />}
      {provider && (!oauth || mail.oauthPending) && <label className="mail-field">{t(mail.oauthPending
        ? 'client.mail.confirmationCode' : gmailPassword ? 'client.mail.appPassword' : passwordLabel)}
        <input required value={code}
        type={oauth ? 'text' : 'password'} autoComplete={oauth ? 'one-time-code' : 'off'}
        onChange={event => setCode(event.target.value)} /></label>}
      {mail.oauthPending && <div className="mail-note"><p>{t('client.mail.awaitingAuthorization')}</p>
        <button type="button" className="mail-link" onClick={() => openLink(mail.authorizationUrl)}>
          {t('client.mail.continueConnection')}<ArrowUpRight size={15} /></button></div>}
      {provider && provider !== 'other' && !oauth && <div className="mail-note">
        <p>{t(gmailPassword ? 'client.mail.gmailAppPasswordHelp' : 'client.mail.authorizationHelp')}</p>
        {guide && <button type="button" className="mail-link" onClick={() => openLink(guide)}>
          {t(gmailPassword ? 'client.mail.manageGoogleAppPasswords' : 'client.mail.getAuthorizationCode')}
          <ArrowUpRight size={15} /></button>}
      </div>}
      {reopenError && <p className="mail-note" role="alert">{t('client.mail.failed')}</p>}
      <div className="mail-privacy"><LockKeyhole size={16} /><p>{t('client.mail.credentialPrivacy')}</p></div>
      {provider ? <button className="mail-primary" type="submit" disabled={!ready}>
        {oauth ? <ExternalLink size={16} /> : <Link2 size={16} />}{t(action)}</button>
        : <p className="mail-note" role="status">{t('client.mail.noProviders')}</p>}
    </fieldset>
  </form></div>;
}

export { ComposeMail } from './ComposeMail';
