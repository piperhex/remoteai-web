import { displayError } from '../../localization/browserClient';
import { Check, ChevronDown, Folder, FolderMinus } from 'lucide-react';
import { GitProjectDialog } from '../../git/project/GitProjectDialog';
import { t, useLanguage } from '../../localization/browserClient';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { useProjectSwitch, type ProjectSwitchProps } from '../client/useProjectSwitch';
import { ChatProjectPicker } from './ChatProjectPicker';
import { ChatProjectBranch } from './ChatProjectBranch';
import './projectSwitch.css';
import { ProjectBrowserButton } from '../../project-browser/views/ProjectBrowserButton';
import { RemoteProjectPicker } from '../../conversation/remote/RemoteProjectPicker';

export function ChatProjectSwitch(props: ProjectSwitchProps) {
  useLanguage();
  const picker = useProjectSwitch(props);
  const desktop = useDesktopLayout();
  if (desktop) return <div className="chat-project-switch">
    <RemoteProjectPicker {...props} />
    <ProjectBrowserButton client={props.controller.guiTools.projectBrowser} cwd={picker.cwd}
      active={props.active} connected={props.state.ready && !props.state.workspaceBusy}
      className="chat-project-trigger chat-project-files-trigger" />
  </div>;
  return <div className="chat-project-switch chat-mobile-project-switch">
    <button type="button" className="chat-project-trigger" aria-label={t("client.chat.chooseProject")} title={picker.label}
      aria-haspopup="dialog" aria-expanded={!!picker.screen} disabled={picker.disabled} onClick={picker.open}>
      <Folder size={16} aria-hidden="true" /><span>{picker.label || t("client.chat.noProjectSelected")}</span>
      <ChevronDown size={14} aria-hidden="true" />
    </button>
    <ProjectBrowserButton client={props.controller.guiTools.projectBrowser} cwd={picker.cwd}
      active={props.active} connected={props.state.ready && !props.state.workspaceBusy}
      className="chat-project-trigger chat-project-files-trigger" />
    {picker.branchPicker && <ChatProjectBranch key={picker.cwd} {...picker.branchPicker} />}
    {picker.screen === 'projects' && !picker.disabled && <AdaptiveSheet open title={t("client.chat.chooseProject")}
      width={400} className="chat-project-selection" onClose={picker.close}>
      <div className="chat-project-choices">
        {picker.loading && <p role="status" className="chat-muted">{t("client.projectBrowser.loading")}</p>}
        {!!picker.error && <div><p role="alert" className="chat-error">{displayError(picker.error)}</p>
          <button type="button" className="chat-button" onClick={picker.retry}>{t("client.terminal.retry")}</button></div>}
        <div className="chat-project-options chat-scroll">
          <button type="button" className="chat-project-option" aria-pressed={!picker.cwd}
            onClick={() => picker.choose(null)}>
            <FolderMinus size={18} aria-hidden="true" /><span>
              <strong>{t('client.projectPicker.workWithoutProject')}</strong></span>
            {!picker.cwd && <Check size={18} aria-hidden="true" />}
          </button>
          {!picker.loading && !picker.error && !picker.projects.length
            && <p className="chat-muted">{t("client.conversation.noProjectsYet")}</p>}
          {picker.projects.map(project => <button type="button" key={project.cwd} className="chat-project-option"
            aria-pressed={project.cwd === picker.cwd} onClick={() => picker.choose(project)}>
            <Folder size={18} aria-hidden="true" />
            <span><strong>{project.label}</strong><small>{project.cwd}</small></span>
            {project.cwd === picker.cwd && <Check size={18} aria-hidden="true" />}
          </button>)}
        </div>
        <button type="button" className="chat-button chat-project-create" onClick={picker.create}>
          {t("client.conversation.newProject")}</button>
        <button type="button" className="chat-button chat-project-create chat-project-git" onClick={picker.git}>
          {t('client.gitProject.new')}</button>
      </div>
    </AdaptiveSheet>}
    {picker.screen === 'git' && !picker.disabled && <GitProjectDialog mobile cwd={picker.cwd}
      projects={picker.projects} sync={props.controller.guiTools.git.sync}
      mutate={props.controller.guiTools.projectBrowser.mutate} load={props.controller.loadProjectDirectories}
      close={picker.close} choose={picker.choose} />}
    {picker.screen === 'create' && !picker.disabled
      && <ChatProjectPicker cwd={picker.cwd} projects={picker.projects}
        title={t('client.conversation.newProject')}
        mutate={props.controller.guiTools.projectBrowser.mutate}
        load={props.controller.loadProjectDirectories} close={picker.close} choose={picker.choose} />}
  </div>;
}
