import { message } from 'antd';
import { downloadManager } from '../downloads/manager';
import { uiText } from '../localization/uiText';
import type { fileApi } from '../conversation/fileApi';
import type { ChatController } from './client/controller';
import type { ProjectDocuments } from './client/projectDocuments';

/** File operations target the connected computer. Downloads are saved on the viewing device. */
export function remoteFileActions(controller: ChatController, project?: ProjectDocuments): typeof fileApi {
  const disconnected = () => new Error(uiText('client.desktopGuiExtras.connectToTheRemoteComputerAndTryAgain'));
  const files = () => {
    if (!controller.snapshot().ready) throw disconnected();
    return project?.files ?? controller.guiTools.files;
  };
  return {
    applications: async () => files().applications(),
    perform: async (target, action) => {
      const client = files();
      if (action.type !== 'saveAs') return client.perform(target, action);
      if (project) {
        const path = project.path(target.path);
        const { browserHost } = await import('../project-browser/views/browserHost');
        const download = browserHost(project.browser).download;
        if (!download) throw disconnected();
        await download({ cwd: project.cwd, path });
        return { path, saved: true };
      }
      const connection = downloadManager.connectionForFile(controller.files);
      if (!connection || !target.threadId) throw disconnected();
      await downloadManager.enqueue({ owner: connection.owner, deviceId: connection.deviceId,
        deviceName: connection.deviceName, scope: 'project', threadId: target.threadId, path: target.path });
      void message.success({ content: uiText('client.downloads.addedToDownloads'),
        style: { maxWidth: 400, marginInline: 'auto' } });
      return { path: target.path, saved: false };
    },
  };
}
