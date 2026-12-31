import { useEffect, useRef, useState } from 'react';
import { Button, ConfigProvider, Input, Modal } from 'antd';
import { FolderGit2, FolderOpen, GitBranch, GitFork } from 'lucide-react';
import { uiText as t, guiLocale } from '../../localization/uiText';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { ProjectExplorer } from '../../project-explorer/ProjectExplorer';
import { ChatProjectPicker } from '../../remote-chat/views/ChatProjectPicker';
import { useGitProject, type GitProjectModel } from '../../remote-chat/gitExtras/useGitProject';
import { deviceUrl, projectParent, type GitProjectProps } from '../../remote-chat/gitExtras/projectForm';
import { openExternalWebsite } from '../../browser/ExternalWebsiteLink';
import { GitFeedback, Remember, useProjectTheme } from './GitLogin';
import { keepProjectOpen } from './ProjectStatus';
import { useGitPageVisibility } from '../useGitPageVisibility';
import { CloneOptions, UrlFields } from './GitUrlFields';
import { HostedLogin, HostedRepos, Sources } from './GitHosting';
import styles from './GitProject.module.less';

type Props = GitProjectProps & { mobile?: boolean };
type Fields = { model: GitProjectModel; chooseKey?: () => void };

function ProjectMode({ model }: Fields) {
  return <div role="group" className={styles.mode} aria-label={t('client.gitProject.new')}>
    <button type="button" aria-pressed={model.clone} onClick={() => model.change({ mode: 'clone' })}>
      <GitFork size={16} aria-hidden />{t('client.gitSync.clone')}</button>
    <button type="button" aria-pressed={!model.clone} onClick={() => model.change({ mode: 'init' })}>
      <FolderGit2 size={16} aria-hidden />{t('client.gitProject.empty')}</button>
  </div>;
}

function Destination({ model }: Fields) {
  const { form, change, clone } = model;
  return <>
    <div className={styles.field}>
      <label htmlFor="git-project-directory">{t('client.gitProject.directory')}</label>
      <Input id="git-project-directory" autoComplete="off" maxLength={4096} spellCheck={false}
        autoFocus={!clone} value={model.path} onChange={event => model.directory(event.target.value)}
        suffix={<Button type="text" size="small" aria-label={t('client.gitProject.browse')}
          onClick={() => model.browse(true)} icon={<FolderOpen size={16} />} />} />
      {!clone && <small>{t('client.gitProject.directoryHint')}</small>}
    </div>
    {!clone && <label className={styles.field}>{t('client.gitSync.initialBranch')}
      <Input value={form.branch} maxLength={200} spellCheck={false} prefix={<GitBranch size={15} />}
        onChange={event => change({ branch: event.target.value })} /></label>}
  </>;
}

function Actions({ model, close }: Fields & { close: () => void }) {
  const { job, clone, needsLogin: login, canLogin } = model;
  if (model.created) return <div className={styles.actions}>
    <Button type="primary" onClick={model.open}>{t('client.gitProject.open')}</Button></div>;
  if (job.trust) return <div className={styles.actions}>
    <Button onClick={job.clear}>{t('client.accounts.cancel')}</Button>
    <Button type="primary" onClick={job.confirm}>{t('client.gitProject.trust')}</Button>
  </div>;
  return <div className={styles.actions}>
    <Button disabled={job.busy && (!job.connected || job.running?.cancelling)} onClick={job.busy ? job.cancel : close}>
      {t('client.accounts.cancel')}</Button>
    {job.running?.manual && <Button type="primary" disabled={!job.connected || job.running.refreshing}
      onClick={job.refresh}>
      {t('client.accounts.refreshStatus')}</Button>}
    {!job.busy && <Button type="primary"
      disabled={login ? !canLogin : !model.ready} onClick={login ? () => model.login() : model.submit}>
      {login ? t('client.gitProject.signIn') : t(clone ? 'client.gitSync.clone' : 'client.gitSync.init')}
    </Button>}
  </div>;
}

function ProjectFields({ model, chooseKey }: Fields) {
  const { form, job, clone } = model;
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!(job.busy || job.error || job.trust || model.verified || model.created)) return;
    const element = body.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [job.busy, job.error, job.trust, job.running?.progress.code, job.running?.interruption, job.running?.manual,
    model.verified, model.created]);
  const hosted = form.source !== 'url';
  const showDestination = !clone || !hosted || !!form.account;
  return <div className={styles.body} ref={body}>
    <fieldset disabled={job.busy || !!job.trust || !!model.created}>
      <ProjectMode model={model} />
      <div className={clone ? styles.clone : styles.init}>
        {clone && <Sources model={model} />}
        <div className={styles.stack}>
          {clone && !hosted && <UrlFields model={model} chooseKey={chooseKey} />}
          {clone && hosted && !form.account && <HostedLogin model={model} />}
          {clone && hosted && form.account && <HostedRepos model={model} />}
          {showDestination && <Destination model={model} />}
          {clone && showDestination && <CloneOptions model={model} />}
          {clone && form.account && <Remember form={form} change={model.change} />}
        </div>
      </div>
    </fieldset>
    <GitFeedback job={job} url={form.url} verified={clone && model.verified} footerTrust
      authorize={() => void openExternalWebsite(deviceUrl)} />
    {model.created?.partial && <div role="alert">{t('client.gitProject.partial')}</div>}
    {model.created?.saveFailed && <div role="alert">{t('client.gitProject.saveFailed')}</div>}
  </div>;
}

export function GitProjectDialog(props: Props) {
  const visible = useGitPageVisibility();
  const model = useGitProject({ ...props, connected: visible && props.connected !== false });
  const [key, chooseKey] = useState(false);
  const style = useProjectTheme();
  const { job } = model;
  if (!visible) return null;
  const close = () => { if (!job.busy) props.close(); };
  const title = t('client.gitProject.new');
  const footer = <Actions model={model} close={close} />;
  const content = <ProjectFields model={model} chooseKey={props.mobile ? undefined : () => chooseKey(true)} />;
  if (key) return <ProjectExplorer mode="selectPath" fileOnly t={t} locale={guiLocale()} load={props.load}
    cwd={/^(?:[a-z]:[\\/]|[\\/])/i.test(model.form.keyPath) ? projectParent(model.form.keyPath) : ''}
    title={t('client.gitProject.sshMethod')} chooseLabel={t('client.projectBrowser.ok')}
    close={() => chooseKey(false)} acceptsFile={name => !name.toLowerCase().endsWith('.pub')}
    choosePath={keyPath => { model.change({ keyPath }); chooseKey(false); }} />;
  if (model.browsing) return <ChatProjectPicker {...props} cwd={model.browseFrom}
    title={t('client.gitProject.browse')} close={() => model.browse(false)}
    choose={project => model.choose(project.cwd)} />;
  return <ConfigProvider button={{ autoInsertSpace: false }}
    theme={props.mobile ? { token: { colorPrimary: '#0b8065' } } : undefined}>
    {props.mobile ? <AdaptiveSheet open title={title} presentation="bottom" onClose={close}
      mobileDismissible={!job.busy} style={style} className={styles.mobile}>{content}{footer}</AdaptiveSheet>
      : <Modal open centered title={title} width={736} style={style} className={styles.dialog}
        wrapProps={job.busy ? { onKeyDownCapture: keepProjectOpen } : undefined}
        onCancel={close} maskClosable={false} closable={!job.busy} keyboard={!job.busy} footer={footer}>
        {content}
      </Modal>}
  </ConfigProvider>;
}
