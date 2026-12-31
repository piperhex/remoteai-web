import type { WebhookClient } from './protocol';
import { useWebhookPreview } from './useWebhookPreview';
import { WebhookView, type WebhookProps } from './WebhookView';
import { useWebhookComposer } from './useWebhookDraft';

interface Props extends WebhookProps {
  client?: WebhookClient;
  active?: boolean;
  mobile?: boolean;
  openWebsite?: (url: string) => void;
}

export default function WebhookPage({ openWebsite, ...props }: Props) {
  const preview = useWebhookPreview();
  const compose = useWebhookComposer(props.client, props.onOpenThread, props.active);
  return <WebhookView {...props} compose={compose}
    preview={props.mobile && openWebsite ? { open: openWebsite } : preview} />;
}
