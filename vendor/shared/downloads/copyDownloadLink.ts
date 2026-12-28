import { message } from 'antd';
import { copyText } from '../clipboard';
import { controlBrowserDownload } from './browserTasks';
import { downloadUrl } from './downloadUrl';
import { displayText } from '../localization/browserClient';
import type { DownloadTask } from './types';

export function canCopyDownloadLink(task: DownloadTask) {
  return task.browser ? task.browser.canCopyLink === true : !!downloadUrl(task.website);
}

export async function copyDownloadLink(task: DownloadTask) {
  if (task.browser) {
    if (!task.browser.canCopyLink) return false;
    await controlBrowserDownload(task, 'copyLink');
  } else {
    const link = downloadUrl(task.website);
    if (!link) return false;
    await copyText(link);
  }
  return true;
}

/** One themed notification per list. Copying must never pause or retry a transfer. */
export function useCopyDownloadLink(text = displayText, layout: 'desktop' | 'mobile' = 'desktop') {
  const mobile = layout === 'mobile';
  const [notice, feedback] = message.useMessage(mobile
    ? { maxCount: 1, duration: 2.2, top: 'env(safe-area-inset-top, 0px)' } : { maxCount: 1 });
  const notify = (type: 'success' | 'error') => {
    const success = type === 'success';
    void notice.open({
      key: 'download-copy-link', type, style: { maxWidth: 400, marginInline: 'auto' },
      content: text(success ? 'client.officialAccounts.linkCopied' : 'client.app.couldNotCopyPleaseTryAgain'),
      ...(mobile && { className: 'mobile-download-copy', icon: success ? '✓' : '!' }),
    });
  };
  const copyLink = async (task: DownloadTask) => {
    try {
      if (await copyDownloadLink(task)) notify('success');
    } catch { notify('error'); }
  };
  return { copyLink, feedback };
}
