import { createContext, useContext, useState, type ReactNode } from 'react';
import { ChatFilePreview, type FilePreviewContext } from './ChatFilePreview';
import { parseFileReference, type FileReference } from '../../chat/fileReference';
import { DetailsContext } from '../../conversation/detailsContext';
import { previewReference } from '../../file-preview/workspace/references';
import { isDownloadOnlyFile } from './ChatDownloadFile';
import { FileEnvironmentContext } from '../../conversation/fileEnvironment';
import { MessageLink } from '../../conversation/MessageLink';
import { FileMenu } from '../../conversation/FileMenu';
import fileStyles from '../../conversation/FileMenu.module.less';
import { chatBrowserResource } from './chatBrowserResource';
import { ExternalWebsiteLink } from '../../browser/ExternalWebsiteLink';
import { PresentationLinks } from '../../chat/projectPresentation';

export const ChatFileContext = createContext<FilePreviewContext | null>(null);

function FilePreviewLink({ path, line, column, children }: FileReference & { children: ReactNode }) {
  const context = useContext(ChatFileContext)!;
  const panel = useContext(DetailsContext);
  const presentations = useContext(PresentationLinks);
  const [preview, setPreview] = useState(false);
  const open = () => {
    if (presentations?.open(path)) return;
    if (panel?.openResource) {
      panel.openResource(chatBrowserResource({ path, line, column }, context));
    } else if (panel?.openRemoteFile && !isDownloadOnlyFile(path)) {
      void panel.openRemoteFile({ path, line, column, threadId: context.threadId });
    } else setPreview(true);
  };
  return <span className="chat-file-link">
    <button type="button" className={fileStyles.link}
      disabled={(!context.ready || !context.threadId) && !presentations?.canOpen(path)}
      onClick={open}>{children}</button>
    {preview && <ChatFilePreview path={path} line={line} context={context} onClose={() => setPreview(false)} />}
  </span>;
}

export function ChatFileLink({ href, children }: { href?: string; children?: ReactNode }) {
  const context = useContext(ChatFileContext);
  const panel = useContext(DetailsContext);
  const environment = useContext(FileEnvironmentContext);
  const file = context?.basePath ? previewReference(href ?? '', context.basePath) : parseFileReference(href ?? '');
  if (environment) return file ? <FileMenu {...file} preview>{children}</FileMenu>
    : <MessageLink href={href}>{children}</MessageLink>;
  if (file && context) return <FilePreviewLink key={`${context.threadId}:${file.path}`}
    {...file}>
    {children}</FilePreviewLink>;
  if (!href || !/^https?:\/\//i.test(href)) return <span>{children}</span>;
  if (panel) return <MessageLink href={href}>{children}</MessageLink>;
  return <ExternalWebsiteLink href={href}>{children}</ExternalWebsiteLink>;
}
