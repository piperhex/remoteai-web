import { displayError } from '../../localization/browserClient';
import { t, useLanguage } from '../../localization/browserClient';
import { useEffect, useState } from 'react';
import { Grid } from 'antd';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { isMarkdownPath, type TextPreview } from '../textPreview';
import type { FileClient } from '../fileDownload';
import { isVideoPath } from '../video';
import { ChatCodeBlock } from './ChatCodeBlock';
import { ChatCopyButton } from './ChatCopyButton';
import { JsonPreview } from '../../file-preview/JsonPreview';
import { isJsonPath } from '../../file-preview/jsonHighlightLimit';
import { ResourceFileNavigationContext } from '../../file-preview/workspace/resourceNavigation';
import { ChatMarkdownPreview } from './ChatMarkdownPreview';
import { ChatDocumentPreviewActions } from './ChatDocumentPreviewActions';
import { ChatHtmlPreview, isHtmlPath } from './ChatHtmlPreview';
import { ChatImage } from './ChatImage';
import { loadVideoPreview } from './videoPreview';
import { FileDownloadButton } from '../../downloads/FileDownloadButton';
import { ImageFileDownload } from './ImageFileDownload';
import { localImageSource } from '../../chat/imageSources';
import type { PreviewLoadOptions, PreviewProgress } from '../previewProgress';
import { PreviewTransferProgress } from '../../chat/PreviewTransferProgress';
import { ChatDownloadFile, isDownloadOnlyFile } from './ChatDownloadFile';
import { ChatFileContext } from './ChatFileLink';
import { filePreviewError } from '../fileErrors';
import { filePreviewKind } from '../../file-preview/kinds';
import { usePreviewPlayer } from '../../browser/media';
import { ChatPdfBrowser } from './ChatPdfBrowser';
import { ChatWorkbookPreview } from './ChatWorkbookPreview';
import { ChatPresentationPreview } from './ChatPresentationPreview';
import { isPresentation } from '../../file-preview/office/format';
import type { fileApi } from '../../conversation/fileApi';
import { ChatWorkspaceTextPreview } from './ChatWorkspaceTextPreview';
import './filePreview.css';

export interface FilePreviewContext {
  deviceId?: string;
  client: FileClient; threadId: string | null; ready: boolean;
  basePath?: string;
  actions?: typeof fileApi;
  load?: (threadId: string, path: string, options?: PreviewLoadOptions) => Promise<TextPreview>;
}
function isTextFile(path: string) {
  return !filePreviewKind(path) && !isPresentation(path) && !localImageSource(path);
}
function isDocument(path: string) { return isMarkdownPath(path) || isHtmlPath(path); }

function usePreviewText(path: string, context: FilePreviewContext) {
  const [result, setResult] = useState<TextPreview>();
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<PreviewProgress>();
  useEffect(() => {
    const observer = new AbortController();
    setResult(undefined); setError(''); setProgress(undefined);
    if (!context.threadId || !context.load || !context.ready) { setError(t("client.chat.connectToYourComputerToPreviewThisFile")); return; }
    void context.load(context.threadId, path, { signal: observer.signal,
      onProgress: value => { if (!observer.signal.aborted) setProgress(value); },
    }).then(value => { if (!observer.signal.aborted) setResult(value); })
      .catch(cause => {
        if (!observer.signal.aborted) setError(displayError(filePreviewError(cause, "暂时无法预览此文件，可以下载后查看。")));
      });
    return () => { observer.abort(); };
  }, [context.load, context.threadId, context.ready, path]);
  return { result, error, progress };
}

export function TextFile({ path, context, line, source: controlledSource, workspace, mobile, showReference = true,
  showDownload = true }: {
  path: string; context: FilePreviewContext; line?: number; source?: boolean; mobile?: boolean;
  workspace?: { active: boolean; column?: number }; showReference?: boolean; showDownload?: boolean;
}) {
  useLanguage();
  const { result, error, progress } = usePreviewText(path, context);
  const [localSource, setSource] = useState(false);
  const source = controlledSource ?? localSource;
  const actions = !workspace && controlledSource === undefined && isDocument(path) &&
    <ChatDocumentPreviewActions path={path} source={source} toggle={() => setSource(value => !value)}
      disabled={!result || !context.ready} copyText={mobile || source ? undefined : result?.text}
      download={showDownload && <FileDownloadButton compact path={path} context={context} />} />;
  if (error) return <>{actions}<p className="chat-file-preview-note" role="status">{displayError(error)}</p>
    {workspace && <FileDownloadButton path={path} context={context} />}</>;
  if (!result) return <>{actions}
    <PreviewTransferProgress progress={progress} label={t("client.chat.loadingFile")} /></>;
  const preview = workspace ? <ChatWorkspaceTextPreview result={result} line={line} column={workspace.column}
    context={context} active={workspace.active} /> : <>
    {showReference && line && <p className="chat-muted">{t("client.shared.referencedLine", { line })}</p>}
    {isHtmlPath(path) ? <ChatHtmlPreview text={result.text} path={result.path} source={source}
      client={context.client} threadId={context.threadId!} />
      : isMarkdownPath(path) ? <ChatMarkdownPreview text={result.text} source={source} />
      : isJsonPath(path) ? <><ChatCopyButton text={result.text} label={t('client.chat.copyFileContents')} />
        <JsonPreview text={result.text} size={result.size} line={line} /></>
      : <ChatCodeBlock text={result.text} language={path.split('.').at(-1)} label={path.split(/[\\/]/).at(-1)}
        copyLabel={t("client.chat.copyFileContents")} />}</>;
  // Phones use the in-place image viewer so closing an original keeps the report and its pending transfers.
  if (mobile && isHtmlPath(path)) return <ResourceFileNavigationContext.Provider value={null}>
    {actions}{preview}
  </ResourceFileNavigationContext.Provider>;
  return <>{actions}{isMarkdownPath(result.path)
    ? <ChatFileContext.Provider value={{ ...context, basePath: result.path }}>{preview}</ChatFileContext.Provider>
    : preview}</>;
}
function VideoFile({ path, context, active }: { path: string; context: FilePreviewContext; active: boolean }) {
  useLanguage();
  const player = usePreviewPlayer(!active);
  const [url, setUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let loaded: Awaited<ReturnType<typeof loadVideoPreview>> | undefined;
    if (!context.threadId || !context.ready) { setError(t("client.chat.connectToYourComputerToPreviewThisFile")); return; }
    void loadVideoPreview({ client: context.client, threadId: context.threadId, path, signal: controller.signal,
      progress: (received, total) => { if (!controller.signal.aborted) setProgress(Math.round(received / total * 100)); },
    }).then(async result => {
      loaded = result;
      if (controller.signal.aborted) await result.dispose();
      else setUrl(result.url);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error && cause.message === t("client.chat.thisVideoIsLargeDownloadItToPlay")
        ? cause.message : t("client.chat.videoPreviewUnavailableDownloadItToPlay"));
    });
    return () => { controller.abort(); void loaded?.dispose(); };
  }, [context.client, context.threadId, context.ready, path]);
  if (error) return <p role="status" className="chat-error">{displayError(error)}</p>;
  if (!url) return <p role="status" className="chat-muted">{t("client.chat.preparingVideo")} {progress}%</p>;
  return <video {...player} controls playsInline src={url} style={{ width: '100%', maxHeight: '60dvh' }}
    onError={() => setError(t("client.chat.yourBrowserCannotPlayThisFormatDownloadTheVideoTo"))} />;
}
export function ChatFilePreviewContent({ path, line, context, active = true, showDownload = true, source, mobile }: {
  path: string; line?: number; context: FilePreviewContext; active?: boolean; showDownload?: boolean;
  source?: boolean; mobile?: boolean;
}) {
  useLanguage();
  if (filePreviewKind(path) === 'pdf') return <ChatPdfBrowser path={path} context={context} active={active} />;
  if (filePreviewKind(path) === 'workbook') return <ChatWorkbookPreview {...{ path, context, active, showDownload }} />;
  if (isPresentation(path)) return <ChatPresentationPreview {...{ path, context, active, showDownload }} />;
  if (mobile && isTextFile(path)) return <div className="chat-mobile-text-preview">
    <div className="chat-file-metadata">
      <span>{t('client.mobile.currentFileContent')}
        {line ? t('client.mobile.referencedLine', { value1: line }) : ''}</span>
      <FileDownloadButton path={path} context={context} compact />
    </div>
    <TextFile key={path} path={path} context={context} line={line} showReference={false} />
  </div>;
  const image = /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(path);
  const hasDocumentToolbar = isDocument(path) && source === undefined;
  const mobileTab = mobile && hasDocumentToolbar;
  return <ChatFileContext.Provider value={{ ...context, basePath: path }}>
    <div className={`chat-detail-stack${mobileTab ? ' chat-mobile-document-preview' : ''}`}>
      {showDownload && !hasDocumentToolbar && (localImageSource(path) ? <ImageFileDownload path={path} />
        : <FileDownloadButton path={path} context={context} />)}
      {image ? <ChatImage source={path} description={t("client.projectBrowser.filePreview")} />
      : isVideoPath(path) ? <VideoFile path={path} context={context} active={active} />
        : <TextFile key={path} path={path} context={context} line={line} source={source} mobile={mobile}
            showDownload={showDownload} />}</div>
  </ChatFileContext.Provider>;
}

export function ChatFilePreview({ path, line, context, onClose }: {
  path: string; line?: number; context: FilePreviewContext; onClose: () => void;
}) {
  useLanguage();
  const screens = Grid.useBreakpoint();
  const mobile = !screens.md;
  const [source, setSource] = useState(false);
  if (filePreviewKind(path) === 'pdf') return <ChatPdfBrowser path={path} context={context} onClose={onClose} />;
  if (isDownloadOnlyFile(path)) return <ChatDownloadFile path={path} context={context} onClose={onClose} />;
  return <AdaptiveSheet open truncateTitle title={path.split(/[\\/]/).at(-1) || t("client.projectBrowser.filePreview")}
    className="chat-file-preview-sheet" mobileFullscreen
    titleAction={mobile && !isTextFile(path) && (isDocument(path)
      ? <ChatDocumentPreviewActions path={path} source={source} disabled={!context.ready || !context.threadId}
        toggle={() => setSource(value => !value)}
        download={<FileDownloadButton compact path={path} context={context} />} />
      : localImageSource(path) ? <ImageFileDownload path={path} compact />
        : <FileDownloadButton path={path} context={context} compact />)}
    width={800} onClose={onClose}>
    <ChatFilePreviewContent path={path} line={line} context={context} mobile={mobile} showDownload={!mobile}
      source={mobile ? source : undefined} />
  </AdaptiveSheet>;
}
