import { forwardRef, useMemo, type ComponentPropsWithoutRef } from 'react';
import { browserFileRenderer } from '../../file-preview/BrowserFilePreview';
import { projectPreviewLoader } from '../../file-preview/projectLoader';
import { ProjectBrowser, type ProjectBrowserHandle } from '../ProjectBrowser';
import { ProjectDownloadCard } from './ProjectDownloadCard';
import '../fileHistoryScrollbar.less';

type Props = Omit<ComponentPropsWithoutRef<typeof ProjectBrowser>, 'renderPreview'>;

export default forwardRef<ProjectBrowserHandle, Props>(function ProjectBrowserWithPreview(props, ref) {
  const { client, cwd, host } = props;
  const load = useMemo(() => projectPreviewLoader(client, cwd), [client, cwd]);
  const renderPreview = useMemo(() => browserFileRenderer(load,
    ({ document, connected }) => host.renderUnsupportedFile?.(document.path)
      ?? <ProjectDownloadCard file={{ cwd, path: document.path }} connected={connected} download={host.download} />
  ), [load, cwd, host]);
  return <ProjectBrowser {...props} ref={ref} renderPreview={renderPreview} />;
});
