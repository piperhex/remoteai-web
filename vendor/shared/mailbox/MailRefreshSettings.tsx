import { Button, Input } from 'antd';
import { useId } from 'react';
import { AdaptiveSheet } from '../layout/AdaptiveSheet';
import { useDesktopLayout } from '../layout/useDesktopLayout';
import { displayText as t } from '../localization/messages';
import { type MailRefreshInterval, mailRefreshRange } from './refreshInterval';
import { useRefreshSettings } from './useRefreshSettings';

export function MailRefreshSettings({ interval, close }: { interval: MailRefreshInterval; close: () => void }) {
  const form = useRefreshSettings(interval, close);
  const id = useId();
  const desktop = useDesktopLayout();
  return <AdaptiveSheet open title={t('client.app.settings')} onClose={form.close} width={380}
    presentation={desktop ? 'adaptive' : 'bottom'} className="mail-choice-sheet mail-refresh-sheet">
    <form className="mail-refresh-settings" onSubmit={event => { event.preventDefault(); void form.save(); }}>
      <label htmlFor={id}>{t('client.mobile.refreshPeriodSeconds')}</label>
      <Input id={id} inputMode="numeric" value={form.value} disabled={form.saving}
        aria-invalid={!form.valid} status={form.valid ? undefined : 'error'} aria-describedby={id + '-range'}
        onChange={event => form.setDraft(event.target.value)} />
      <small id={id + '-range'}>{mailRefreshRange}</small>
      {form.failed && <div role="alert">{t('client.mail.failed')}</div>}
      <footer><Button autoInsertSpace={false} disabled={form.saving} onClick={form.close}>{t('client.mail.cancel')}</Button>
        <Button autoInsertSpace={false} type="primary" htmlType="submit" disabled={!form.valid} loading={form.saving}>
          {t('client.projectBrowser.save')}</Button></footer>
    </form>
  </AdaptiveSheet>;
}
