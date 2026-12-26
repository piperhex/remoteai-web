import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { BrowserNavigationContext } from '../../browser/BrowserNavigationProvider';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { DetailsContext, hasReviewPath, type DiffPanelEntry } from '../../conversation/detailsContext';
import { FileEnvironmentContext } from '../../conversation/fileEnvironment';
import { ChatFileContext } from './ChatFileLink';
import { ChatImageContext } from './ChatImage';
import { chatBrowserResource } from './chatBrowserResource';
import { MobileChatDiff } from './MobileChatDiff';
import type { ReadSavedReview } from '../../conversation/savedReview';
import type { BrowserResource } from '../../file-preview/workspace/browserResources';
import type { FilePreviewTarget } from '../../file-preview/workspace/usePreviewHistory';

// The phone has no workspace-wide changes tab.
const ignoreWorkspaceChanges = () => {};

interface Props { standalone?: boolean; children: ReactNode; active: boolean; readSavedReview?: ReadSavedReview }

/** Change preview routing without remounting the conversation and all its scoped drafts. */
export function MobileChatBrowser({ children, active, standalone, readSavedReview }: Props) {
  const { context, diff } = useChatBrowserRoutes(active, standalone, readSavedReview);
  return <DetailsContext.Provider value={context}>{children}{diff}</DetailsContext.Provider>;
}

function useChatBrowserRoutes(active: boolean, standalone?: boolean, readSavedReview?: ReadSavedReview) {
  const navigation = useContext(BrowserNavigationContext);
  const panel = useContext(DetailsContext);
  const environment = useContext(FileEnvironmentContext);
  const files = useContext(ChatFileContext);
  const images = useContext(ChatImageContext);
  const desktop = useDesktopLayout();
  const [review, setReview] = useState<DiffPanelEntry | null>(null);
  const updateReview = useCallback((entry: DiffPanelEntry) => {
    setReview(current => current?.id === entry.id ? { ...entry,
      filePath: hasReviewPath(entry, current.filePath) ? current.filePath : undefined } : current);
  }, []);
  useEffect(() => { setReview(null); }, [files?.threadId, active, desktop]);
  if ((desktop && !standalone) || !navigation || !files) return { context: panel, diff: null };
  const openResource = (resource: BrowserResource) => navigation.openResource({ ...resource,
    render: props => <FileEnvironmentContext.Provider value={environment}>
      <ChatImageContext.Provider value={images}>
        <DetailsContext.Provider value={context}>{resource.render(props)}</DetailsContext.Provider>
      </ChatImageContext.Provider>
    </FileEnvironmentContext.Provider>,
  });
  const openFile = async (target: FilePreviewTarget) => {
    openResource(chatBrowserResource(target, { ...files, threadId: target.threadId }));
    return true;
  };
  const close = () => setReview(null);
  const details = !standalone && panel ? panel : {
    open: setReview, update: updateReview, setConversationChanges: ignoreWorkspaceChanges,
    showingChanges: !!review, visible: !!review, close,
  };
  const context = { ...details, standalone, readSavedReview, openFile, openRemoteFile: openFile, openResource,
    openWebsite: (url: string, options?: { resolved?: boolean }) => navigation.openWebsite(url,
      { ...options, resolve: environment?.resolveWebsite }),
  };
  const diff = active && review && <MobileChatDiff entry={review} readSavedReview={readSavedReview} onClose={close} />;
  return { context, diff };
}
