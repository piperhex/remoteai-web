import { useCallback, useRef, useState, type FormEvent } from 'react';
import { Globe, Settings } from 'lucide-react';
import { AdaptiveSheet } from '../../../../shared/layout/AdaptiveSheet';
import { LanguageSelect } from '../../../../shared/localization/LanguageSelect';
import { LANGUAGE_OPTIONS, setLanguage, t, useLanguage } from '../../../../shared/localization/browserClient';
import { defaultApiBaseUrl, saveLoginServer } from '../api';
import { useLoginKeyboardInset, useLoginSheet } from './useLoginSheet';

interface SettingsProps {
  disabled: boolean;
  server: string;
  onSave: (value: string) => void;
}

export function LoginSettings({ disabled, server, onSave }: SettingsProps) {
  const language = useLanguage();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(server);
  const [error, setError] = useState('');
  const defaultServer = defaultApiBaseUrl();
  const label = t('client.mobile.cloudServerUrl');
  const edit = (value: string) => { setDraft(value); setError(''); };
  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);
  const desktop = useLoginSheet(open, close);
  const sheetStyle = useLoginKeyboardInset(open && !desktop);
  const save = (event: FormEvent) => {
    event.preventDefault();
    try {
      onSave(saveLoginServer(draft));
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('client.mobile.couldNotSaveTryAgain'));
    }
  };

  return <header className="login-toolbar">
    <div className="login-language">
      <Globe size={18} aria-hidden="true" />
      <LanguageSelect label={t('client.settings.language')} value={language} options={LANGUAGE_OPTIONS}
        onChange={setLanguage} />
    </div>
    <button type="button" ref={trigger} className="login-settings" disabled={disabled} aria-haspopup="dialog"
      aria-label={t('client.app.settings')} aria-expanded={open} onClick={() => { edit(server); setOpen(true); }}>
      <Settings size={22} aria-hidden="true" />
      {server !== defaultServer && <span className="login-custom-server" />}
    </button>
    <AdaptiveSheet open={open} title={t('client.app.settings')} onClose={close} width={440}
      className="login-sheet" style={sheetStyle} presentation={desktop ? 'adaptive' : 'bottom'}>
      <form className="login-server-form" noValidate onSubmit={save}>
        <div className="login-label-row">
          <label htmlFor="login-server-url">{label}</label>
          {draft !== defaultServer && <button type="button" className="login-link" onClick={() => edit(defaultServer)}>
            {t('client.chat.restoreDefaults')}
          </button>}
        </div>
        <input id="login-server-url" className="login-address" type="url" inputMode="url" autoCapitalize="none"
          autoComplete="off" autoCorrect="off" spellCheck={false} aria-invalid={!!error}
          aria-describedby="login-address-hint" placeholder={defaultServer} value={draft}
          onChange={event => edit(event.target.value)} />
        <p id="login-address-hint" role={error ? 'alert' : undefined}>
          {error || t('client.app.onlyChangeThisIfYouUseYourOwnServer')}
        </p>
        <div className="login-server-actions">
          <button type="button" onClick={close}>{t('client.accounts.cancel')}</button>
          <button type="submit">{t('client.projectBrowser.save')}</button>
        </div>
      </form>
    </AdaptiveSheet>
  </header>;
}
