import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Button, Input, Modal, theme, type InputRef } from 'antd';
import { FolderClosed, FolderSync } from 'lucide-react';
import { useCliGui } from '../cli-gui/context';
import { remoteErrorText } from '../localization/errors';
import type { MessageTranslator } from '../localization/messages';
import { guiLocale } from '../localization/uiText';
import { ProjectExplorer } from '../project-explorer/ProjectExplorer';
import { projectLocation } from '../remote-chat/projectComputer';
import { directoryProject, type ProjectPickerProps } from '../remote-chat/projectDirectories';
import { projectKey, sectionId } from './directory/projects';
import { PROJECT_NAME_LIMIT, validProjectName, type ProjectEdit } from './projectEdit';
import { projectDisplayPath, projectIdentity } from './projectPaths';
import styles from './ProjectEditDialog.module.less';

export interface ProjectEditor {
  local?: boolean;
  browser: () => Pick<ProjectPickerProps, 'load' | 'mutate' | 'projects'>;
  save: (edit: ProjectEdit) => Promise<void>;
}

interface Props {
  path: string;
  label: string;
  editor: ProjectEditor;
  translate: MessageTranslator;
  disabled: boolean;
  onClose: () => void;
  onRemove: () => Promise<boolean>;
}

function useFixedFolder(path: string) {
  const cli = useCliGui()?.state;
  if (projectLocation(path)) return true;
  if (!cli) return false;
  // Existing CLI sessions resume in their provider's original working directory.
  const id = sectionId(projectKey(path));
  return cli.sessions.some(item => !item.backing && sectionId(projectKey(item.cwd)) === id)
    || Object.values(cli.projects ?? {}).some(rows => rows?.some(row => row.count && sectionId(row.key) === id));
}

export function ProjectEditDialog({ path, label, editor, translate: t, disabled, onClose, onRemove }: Props) {
  const { token } = theme.useToken();
  const [previousName] = useState(label);
  const [name, setName] = useState(label);
  const [folder, setFolder] = useState(path);
  const [browsing, setBrowsing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const input = useRef<InputRef>(null);
  const replaceButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const closeBrowser = () => { setBrowsing(false); replaceButton.current?.focus(); };
  const closeConfirmation = () => { setConfirm(false); removeButton.current?.focus(); };
  // During the opening transition Ant Design may still have focus on the parent dialog.
  const dismissOpeningChild = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || pending.current || (!browsing && !confirm)
      || !event.currentTarget.contains(event.target as Node)) return;
    event.stopPropagation();
    if (browsing) closeBrowser();
    else closeConfirmation();
  };
  const fixed = useFixedFolder(path);
  const displayPath = projectLocation(folder)?.cwd ?? projectDisplayPath(folder);
  const changedFolder = projectIdentity(folder) !== projectIdentity(path);
  const changed = name.trim() !== previousName || changedFolder;
  const canSave = validProjectName(name) && !disabled && !busy && !(changedFolder && fixed);
  const submit = async (remove: boolean) => {
    if (pending.current || disabled || (!remove && !canSave)) return;
    if (!remove && !changed) { onClose(); return; }
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      if (remove) {
        if (!await onRemove()) { setConfirm(false); return; }
      } else await editor.save({ previousName, name: name.trim(), path: folder });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'client.conversation.couldNotSaveTheProjectPleaseTryAgain');
    } finally { pending.current = false; setBusy(false); }
  };
  const close = () => { if (!pending.current) onClose(); };
  const hint = fixed ? t('client.projectActions.fixedFolder') : changedFolder && t('client.projectActions.replaceHint');
  return <Modal open centered width={520} className={styles.dialog} title={t('client.projectActions.edit')}
    afterOpenChange={open => { if (open && !browsing && !confirm) input.current?.focus({ cursor: 'all' }); }}
    wrapProps={{ onKeyDownCapture: dismissOpeningChild }}
    onCancel={close} keyboard={!busy && !browsing && !confirm} maskClosable={!busy && !browsing && !confirm}
    style={{ '--project-divider': token.colorBorderSecondary, '--project-muted': token.colorTextSecondary,
      '--project-hover': token.colorFillTertiary, '--project-focus': token.colorPrimary,
      '--project-ink': token.colorText, '--project-panel': token.colorBgElevated,
      '--project-background': token.colorBgLayout } as CSSProperties}
    closable={busy ? false : { 'aria-label': t('client.projectBrowser.close') }}
    footer={<div className={styles.footer}>
      <Button ref={removeButton} danger type="text" className={styles.remove} disabled={busy || disabled} style={{
        background: token.colorErrorBg, color: token.colorErrorText }}
        onClick={() => setConfirm(true)}>
        {t(editor.local ? 'client.projectActions.removeLocal' : 'client.conversation.removeProject')}
      </Button>
      <div className={styles.actions}>
        <Button type="text" onClick={close} disabled={busy} className={styles.cancel}>
          {t('client.accounts.cancel')}
        </Button>
        <Button type="primary" autoInsertSpace={false} className={styles.save} loading={busy && !confirm}
          disabled={!canSave} onClick={() => void submit(false)}>{t('client.projectBrowser.save')}</Button>
      </div>
    </div>}>
    <div>
      <Input ref={input} className={styles.name} prefix={<FolderClosed size="1.2em" aria-hidden="true" />}
        value={name} aria-label={t('client.composer.projectName')} placeholder={t('client.composer.projectName')}
        maxLength={PROJECT_NAME_LIMIT} disabled={busy}
        onChange={event => { setName(event.target.value); setError(''); }}
        onPressEnter={event => { if (!event.nativeEvent.isComposing) void submit(false); }} />
      <div className={styles.label}>{t('client.composer.sourceFolder')}</div>
      <div className={styles.source}>
        <div className={styles.folder}>
          <FolderClosed size="1.3em" aria-hidden="true" />
          <div><span>{directoryProject(displayPath).label}</span>
            <div className={styles.path}>{displayPath}</div>
          </div>
        </div>
        <button ref={replaceButton} type="button" disabled={busy || disabled || fixed}
          onClick={() => setBrowsing(true)}>
          <FolderSync size="1.2em" aria-hidden="true" />{t('client.projectActions.replaceFolder')}
        </button>
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
      {error && <p className={styles.hint} role="alert" style={{ color: token.colorErrorText }}>
        {remoteErrorText(error)}
      </p>}
    </div>
    {browsing && <ProjectExplorer {...editor.browser()} cwd={folder} t={t} locale={guiLocale()}
      title={t('client.composer.chooseSourceFolder')} close={closeBrowser}
      choose={project => { setFolder(project.cwd); setError(''); closeBrowser(); }} />}
    {confirm && <Modal open centered width={400} title={t('client.projectActions.removeTitle')}
      okText={t('client.conversation.removeProject')} cancelText={t('client.accounts.cancel')}
      okButtonProps={{ danger: true, disabled }} confirmLoading={busy} cancelButtonProps={{ disabled: busy }}
      keyboard={!busy} maskClosable={!busy} closable={!busy} onCancel={closeConfirmation}
      onOk={() => void submit(true)}>
      {t('client.projectActions.removeDescription')}
    </Modal>}
  </Modal>;
}
