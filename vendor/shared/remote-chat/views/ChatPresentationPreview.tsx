import { useMemo } from 'react';
import { FileDownloadButton } from '../../downloads/FileDownloadButton';
import { chatPreviewLoader } from '../../file-preview/chatLoader';
import { FilePreviewPanel } from '../../file-preview/workspace/FilePreviewPanel';
import { t } from '../../localization/browserClient';
import type { FilePreviewContext } from './ChatFilePreview';

export function ChatPresentationPreview({ path, context, active, actions, showDownload = true }: {
  path: string; context: FilePreviewContext; active: boolean; actions?: FilePreviewContext['actions'];
  showDownload?: boolean;
}) {
  const { client, threadId, ready } = context;
  const load = useMemo(() => threadId ? chatPreviewLoader(client, threadId) : undefined, [client, threadId]);
  if (!load || !ready) return <p role="status" className="chat-file-preview-note">
    {t('client.chat.connectToYourComputerToPreviewThisFile')}
  </p>;
  const download = showDownload && <FileDownloadButton compact path={path} context={context} />;
  const name = path.split(/[\\/]/).at(-1) ?? path;
  return <FilePreviewPanel active={active} embedded remoteActions={actions}
    data={{ sessionId: '', name, path, kind: 'presentation', url: '', text: null, remote: true }}
    presentationLoad={load} fileActions={actions ? undefined : download} />;
}
