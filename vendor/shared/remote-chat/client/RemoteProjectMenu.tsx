import type { ReactElement } from 'react';
import { App } from 'antd';
import { ProjectContextMenu } from '../../chat/ProjectContextMenu';
import { hasProjectPath } from '../../chat/projectPaths';
import { useRemoteProjectFolder } from '../../chat/useRemoteProjectFolder';
import { desktopProjectChoices } from '../../cli-gui/projectChoices';
import { remoteErrorText } from '../../localization/errors';
import type { MessageTranslator } from '../../localization/messages';
import { projectActionReason, type ProjectAction } from './projectActions';
import type { ChatController } from './controller';
import type { ChatState } from './types';

export function RemoteProjectMenu({ cwd, label, chatCount, state, controller, translate, buttonClassName,
  showActionButton = true, children }: {
  cwd: string; label: string; chatCount: number; state: ChatState;
  controller: Pick<ChatController, 'projectActions' | 'guiTools' | 'loadProjectDirectories'>;
  translate: MessageTranslator; buttonClassName: string; showActionButton?: boolean; children: ReactElement;
}) {
  const { message } = App.useApp();
  const { openProject, projectFolderDialog } = useRemoteProjectFolder({ controller, state, translate });
  const pinned = hasProjectPath(state.sidebar.pinnedProjects, cwd);
  const disabled = Boolean(projectActionReason(state));
  const run = async (action: ProjectAction) => {
    try {
      await controller.projectActions.run(cwd, action);
      if (action === 'remove') void message.success(<span className="compact-confirm-copy">
        {translate('client.conversation.projectRemovedItsConversationsAreNowInRecent')}</span>);
      return true;
    } catch (error) {
      void message.error(<span className="compact-confirm-copy">{remoteErrorText(error instanceof Error
        ? error.message : 'client.errors.theOperationFailedPleaseTryAgain')}</span>);
      return false;
    }
  };
  const browser = () => ({ load: controller.loadProjectDirectories, mutate: controller.guiTools.projectBrowser.mutate,
    projects: desktopProjectChoices(state, undefined, []) });
  return <><ProjectContextMenu groupPath={cwd} label={label} pinned={pinned} removing={state.projectActionBusy === cwd}
    chatCount={chatCount} editor={{ browser, save: edit => controller.projectActions.edit(cwd, edit) }}
    pinDisabled={disabled} removeDisabled={disabled} onPin={() => void run(pinned ? 'unpin' : 'pin')}
    onOpen={() => void openProject(cwd)} openDisabled={!state.ready}
    onRemove={() => run('remove')} translate={translate} buttonClassName={buttonClassName}
    showActionButton={showActionButton}>
    {children}
  </ProjectContextMenu>{projectFolderDialog}</>;
}
