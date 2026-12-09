import { displayText as t } from '../localization/messages';
import { formatMailServerPort, mailServerPorts, type MailServerSettings } from './client';

const protocols = ['imap', 'smtp'] as const;
const labels = {
  imap: { host: 'client.mail.imapHost', port: 'client.mail.imapPort' },
  smtp: { host: 'client.mail.smtpHost', port: 'client.mail.smtpPort' },
} as const;

export function MailServerFields({ value, change }: {
  value: MailServerSettings; change: (settings: MailServerSettings) => void;
}) {
  return <div className="mail-servers">{protocols.map(protocol => {
    const host = `${protocol}Host` as const;
    const port = `${protocol}Port` as const;
    return <div className="mail-server" key={protocol}>
      <label className="mail-field">{t(labels[protocol].host)}
        <input required autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off"
          value={value[host]} onChange={event => change({ ...value, [host]: event.target.value })} />
      </label>
      <label className="mail-field">{t(labels[protocol].port)}
        <select value={value[port]} onChange={event => change({ ...value, [port]: Number(event.target.value) })}>
          {mailServerPorts[protocol].map(number => <option key={number} value={number}>
            {formatMailServerPort(number)}</option>)}
        </select>
      </label>
    </div>;
  })}<p className="mail-note">{t('client.mail.customServerHelp')}</p></div>;
}
