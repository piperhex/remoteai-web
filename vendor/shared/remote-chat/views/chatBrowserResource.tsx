import { useContext, useMemo } from 'react';
import { fileResourceKey, fileResourceUrl, type BrowserResource }
  from '../../file-preview/workspace/browserResources';
import { filePreviewKind } from '../../file-preview/kinds';
import { ChatFilePreviewContent, TextFile, type FilePreviewContext } from './ChatFilePreview';
import { ChatFileContext } from './ChatFileLink';
import { ChatBinaryFilePreview } from './ChatBinaryFilePreview';
import { ChatWorkbookPreview } from './ChatWorkbookPreview';
import { ChatPresentationPreview } from './ChatPresentationPreview';
import { isPresentation } from '../../file-preview/office/format';
import { isDownloadOnlyFile } from '../filePreview';
import { ResourceDownloadCard } from '../../file-preview/ResourceDownloadCard';
import { FileDownloadButton } from '../../downloads/FileDownloadButton';
import { navigableBrowserResource } from '../../file-preview/workspace/resourceNavigation';
import { FileEnvironmentContext } from '../../conversation/fileEnvironment';
import { FileThreadContext } from '../../conversation/fileApi';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import type { FileReference } from '../../chat/fileReference';
import { isDesktopApp } from '../../platform/localBackend';

function ChatResourceContent({ path, line, column, context, active }: FileReference & {
  context: FilePreviewContext; active: boolean;
}) {
  const nestedContext = useMemo(() => ({ ...context, basePath: path }), [context, path]);
  const environment = useContext(FileEnvironmentContext);
  const desktop = useDesktopLayout();
  const actions = desktop || isDesktopApp ? environment?.actions ?? context.actions : undefined;
  const kind = filePreviewKind(path);
  if (isPresentation(path)) return <FileThreadContext.Provider value={context.threadId}>
    <ChatPresentationPreview {...{ path, context, active }} actions={actions} />
  </FileThreadContext.Provider>;
  if (kind === 'workbook') return <FileThreadContext.Provider value={context.threadId}>
    <ChatWorkbookPreview {...{ path, context, active }} actions={environment?.actions} />
  </FileThreadContext.Provider>;
  const binary = kind && kind !== 'html' && kind !== 'markdown';
  if (isDownloadOnlyFile(path, { mediaPreview: true })) return <ResourceDownloadCard path={path}>
    <FileDownloadButton path={path} context={context} />
  </ResourceDownloadCard>;
  return <ChatFileContext.Provider value={nestedContext}>
    {binary ? <FileThreadContext.Provider value={context.threadId}>
      <ChatBinaryFilePreview path={path} context={context} active={active} actions={actions} />
    </FileThreadContext.Provider>
      : actions ? <TextFile key={path} path={path} line={line} context={context} workspace={{ active, column }} />
      : <ChatFilePreviewContent path={path} line={line} context={context} mobile={!desktop && !isDesktopApp} />}
  </ChatFileContext.Provider>;
}

function chatBrowserPage(file: FileReference, context: FilePreviewContext): BrowserResource {
  const { path } = file;
  return { key: fileResourceKey({ ...file, threadId: context.threadId }),
    reloadOnReopen: filePreviewKind(path) === 'workbook',
    title: path.split(/[\\/]/).at(-1) ?? path, url: fileResourceUrl(path),
    render: props => <ChatResourceContent {...file} context={context} active={props.active} /> };
}

export function chatBrowserResource(file: FileReference, context: FilePreviewContext): BrowserResource {
  return navigableBrowserResource(chatBrowserPage(file, context), path => chatBrowserPage({ path }, context));
}
