import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Input, Toast, type InputRef } from 'antd-mobile';
import { CircleGauge, Eye, EyeOff, LockKeyhole, Mail, MonitorCog, ShieldCheck, Sparkles } from 'lucide-react';
import { AgreementConsent } from '../../../../shared/legal/AgreementConsent';
import { useAgreementConsent } from '../../../../shared/legal/useAgreementConsent';
import { displayError, t, useLanguage } from '../../../../shared/localization/browserClient';
import { loadLoginServer } from '../api';
import { BrandMark } from '../components/BrandMark';
import { RegistrationSheet } from '../components/RegistrationSheet';
import { useAppDispatch, useAppSelector } from '../hooks';
import { clearAuthError, signIn } from '../store';
import { LoginSettings } from './LoginSettings';
import './login.less';

function useLoginKeyboard() {
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    let restingHeight = viewport.height;
    const resize = () => {
      const editing = document.activeElement?.closest('.login-field');
      if (!editing || viewport.height > restingHeight) restingHeight = viewport.height;
      const compact = editing && viewport.width <= 860 && viewport.height < Math.min(640, restingHeight);
      setHeight(compact ? viewport.height : undefined);
    };
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, []);
  return height;
}

function LoginStory() {
  return <section className="login-story">
    <div className="story-grid" />
    <div className="brand-lockup light"><BrandMark /><b>Remote AI</b></div>
    <div className="story-copy">
      <span className="eyebrow"><Sparkles size={14} /> {t('client.app.everyAccountAtAGlance')}</span>
      <h1>{t('client.app.awayFromYourDesk')}<br />{t('client.app.stillInControl')}</h1>
      <p>{t('client.app.viewAccountUsageCheckYourDevicesAndSwitchDesktopAccounts')}</p>
      <div className="story-points">
        <span><CircleGauge size={17} /> {t('client.app.liveUsage')}</span>
        <span><MonitorCog size={17} /> {t('client.app.remoteControl')}</span>
        <span><ShieldCheck size={17} /> {t('client.app.secureSignIn')}</span>
      </div>
    </div>
    <small>{t('client.app.stayConnectedSwitchFreely')}</small>
  </section>;
}

function LoginForm({ server }: { server: string }) {
  const dispatch = useAppDispatch();
  const language = useLanguage();
  const consent = useAgreementConsent();
  const { submitting, error } = useAppSelector(state => state.auth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [registration, setRegistration] = useState(false);
  const passwordRef = useRef<InputRef>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!email.trim() || !password) {
      Toast.show({ icon: 'fail', content: t('client.app.enterYourEmailAndPassword') });
      return;
    }
    void consent.request('login', async () => {
      try {
        await dispatch(signIn({ baseUrl: server, email, password })).unwrap();
        Toast.show({ icon: 'success', content: t('client.app.welcomeBack') });
      } catch {
        // The Redux state renders the actionable server error.
      }
    });
  };
  return <form className="login-form" onSubmit={submit} noValidate>
    <div className="login-label-row">
      <label htmlFor="login-email">{t('client.app.email')}</label>
      <button type="button" className="login-link login-signup" disabled={submitting}
        onClick={() => setRegistration(true)}>
        {t('client.app.signUp')}
      </button>
    </div>
    <div className="login-field">
      <Mail size={19} aria-hidden="true" />
      <Input id="login-email" value={email} onChange={value => { setEmail(value); dispatch(clearAuthError()); }}
        type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="email"
        aria-label={t('client.app.email')} placeholder="name@example.com" enterKeyHint="next" readOnly={submitting}
        onEnterPress={event => { event.preventDefault(); passwordRef.current?.focus(); }} />
    </div>
    <label className="login-password-label" htmlFor="login-password">{t('client.accounts.password')}</label>
    <div className="login-field">
      <LockKeyhole size={19} aria-hidden="true" />
      <Input id="login-password" ref={passwordRef} type={visible ? 'text' : 'password'} value={password}
        onChange={value => { setPassword(value); dispatch(clearAuthError()); }} autoComplete="current-password"
        aria-label={t('client.accounts.password')} placeholder={t('client.app.enterYourPassword')}
        enterKeyHint="go" autoCapitalize="none" autoCorrect="off" readOnly={submitting} />
      <button type="button" className="login-reveal" disabled={submitting} onClick={() => setVisible(!visible)}
        aria-label={t(visible ? 'client.accounts.hidePassword' : 'client.accounts.showPassword')}>
        {visible ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
    <AgreementConsent consent={consent} language={language} disabled={submitting} />
    {error && <div className="form-error" role="alert">{displayError(error)}</div>}
    <div className="login-actions">
      <Button className="login-register" color="primary" fill="outline" size="large" type="button" disabled={submitting}
        onClick={() => setRegistration(true)}>{t('client.app.signUp')}</Button>
      <Button block color="primary" size="large" loading={submitting} disabled={submitting} type="submit">
        {t('client.app.signIn')}
      </Button>
    </div>
    <RegistrationSheet open={registration} onClose={() => setRegistration(false)} />
  </form>;
}

export function LoginView() {
  useLanguage();
  const viewportHeight = useLoginKeyboard();
  const dispatch = useAppDispatch();
  const submitting = useAppSelector(state => state.auth.submitting);
  const [server, setServer] = useState(loadLoginServer);
  const save = (value: string) => {
    setServer(value);
    dispatch(clearAuthError());
  };

  return <main className="login-page" style={{ minHeight: viewportHeight }}>
    <LoginStory />
    <section className="login-panel" data-compact={!!viewportHeight} style={{ minHeight: viewportHeight }}>
      <LoginSettings server={server} disabled={submitting} onSave={save} />
      <div className="login-content">
        {!viewportHeight && <div className="mobile-login-brand">
          <BrandMark />
          <h1>Remote AI</h1>
          <p>{t('client.app.signInToManageYourUsageAndDevicesFromAnywhere')}</p>
        </div>}
        <div className="login-form-wrap">
          <div className="login-welcome">
            <span className="login-kicker">{t('client.app.cloudDashboard')}</span>
            <h2>{t('client.app.welcomeBack')}</h2>
            <p className="login-intro">{t('client.app.signInToManageYourUsageAndDevicesFromAnywhere')}</p>
          </div>
          <LoginForm server={server} />
        </div>
      </div>
    </section>
  </main>;
}
