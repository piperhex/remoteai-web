import type { LoungeController } from './controller';
import type { LoungeAccount, LoungeMessage } from './types';
import type { LoungeReply } from './reply';
import type { PreviewLoungeImage } from './imageGallery';
import { displayText as t } from '../localization/messages';
import { MobileLoungeHistory } from './MobileLoungeHistory';
import { DesktopLoungeHistory } from './DesktopLoungeHistory';

export interface LoungeHistoryProps {
  controller: LoungeController; open: boolean; close: () => void; preview: PreviewLoungeImage;
  reply: (message: LoungeMessage) => void; direct: (user: LoungeAccount) => void;
  profile?: (user: LoungeAccount) => void; mention?: (user: LoungeAccount) => void;
  mobile?: boolean; active?: boolean; locate?: (reference: LoungeReply) => void; navigationError?: string;
}

export function LoungeHistory(props: LoungeHistoryProps) {
  if (props.mobile) return props.open ? <MobileLoungeHistory {...props} /> : null;
  return <DesktopLoungeHistory {...props} />;
}

export function LoungeHistoryWarning({ controller, retrying = false }: {
  controller: LoungeController; retrying?: boolean;
}) {
  return <p className="lounge-history-warning">
    <span role="alert">{t('client.lounge.historySaveFailed')}</span>
    <button type="button" aria-busy={retrying} disabled={retrying} onClick={() => void controller.retryHistory()}>
      {t(retrying ? 'client.shared.retrying' : 'client.lounge.historyRetry')}
    </button>
  </p>;
}
