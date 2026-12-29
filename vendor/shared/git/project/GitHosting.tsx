import { Button, Input } from 'antd';
import { Check, ExternalLink, Github, Gitlab, Link2, LockKeyhole, Search } from 'lucide-react';
import { openExternalWebsite } from '../../browser/ExternalWebsiteLink';
import { uiText as t } from '../../localization/uiText';
import { defaultServer, serverUrl, tokenPage } from '../../remote-chat/gitExtras/projectForm';
import type { GitProjectModel } from '../../remote-chat/gitExtras/useGitProject';
import styles from './GitProject.module.less';

type Props = { model: GitProjectModel };

export function Sources({ model }: Props) {
  return <div className={styles.sources} role="group" aria-label={t('client.gitProject.source')}>
    {([['url', Link2, t('client.gitSync.remoteUrl')], ['github', Github, 'GitHub'],
      ['gitlab', Gitlab, 'GitLab']] as const).map(([source, Icon, label]) =>
      <button key={source} type="button" onClick={() => model.source(source)}
        aria-pressed={model.form.source === source}><Icon size={16} aria-hidden />{label}</button>)}
  </div>;
}

export function HostedLogin({ model }: Props) {
  const { form, login, change, job } = model;
  const server = serverUrl(form.server);
  const generate = tokenPage(form.source, form.server);
  return <div className={styles.stack + ' ' + styles.provider}>
    <label className={styles.field}>{t('client.gitProject.server')}
      <Input type="url" autoComplete="off" value={form.server} maxLength={512} spellCheck={false}
        aria-invalid={!server} onChange={event => change({ server: event.target.value, token: '' })} />
    </label>
    {!server && form.server && <span className={styles.error}>{t('client.gitProject.serverError')}</span>}
    {form.source === 'github' && server === defaultServer.github &&
      <Button block icon={<Github size={16} />} disabled={job.busy} onClick={() => login(true)}>
        {t('client.gitProject.githubLogin')}</Button>}
    <div className={styles.field}>
      <div className={styles.between}>
        <span>{t('client.gitProject.token')}</span>
        {generate && <Button type="link" size="small" icon={<ExternalLink size={13} />}
          onClick={() => void openExternalWebsite(generate)}>{t('client.gitProject.generate')}</Button>}
      </div>
      <Input.Password autoComplete="new-password" value={form.token} maxLength={8192}
        onChange={event => change({ token: event.target.value })} aria-label={t('client.gitProject.token')}
        onPressEnter={event => { event.preventDefault(); login(); }} />
      <small>{t('client.gitProject.providerHint')}</small>
    </div>
  </div>;
}

export function HostedRepos({ model }: Props) {
  const { form, change, search, setSearch, repositories, more, logout } = model;
  const { account } = form;
  if (!account) return null;
  return <div className={styles.stack}>
    <div className={styles.between}><strong>{account.username}</strong>
      <Button size="small" type="link" onClick={logout}>{t('client.gitProject.signOut')}</Button>
    </div>
    <Input prefix={<Search size={15} />} value={search} aria-label={t('client.gitProject.search')}
      autoComplete="off" placeholder={t('client.gitProject.search')} onChange={event => setSearch(event.target.value)} />
    <div className={styles.repos}>
      {!repositories.length && <p>{t('client.gitProject.noRepos')}</p>}
      {repositories.map(item => <button key={item.url} type="button" aria-pressed={item.url === form.url}
        onClick={() => change({ url: item.url })}>
        <span>{item.name}</span>
        {item.private && <LockKeyhole size={14} aria-label={t('client.gitProject.private')} />}
        {item.url === form.url && <Check size={16} aria-hidden />}
      </button>)}
      {account.more && <Button type="link" onClick={more}>{t('client.gitProject.more')}</Button>}
    </div>
  </div>;
}
