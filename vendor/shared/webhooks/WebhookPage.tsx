import { useWebhookPreview } from './useWebhookPreview';
import { WebhookView, type WebhookProps } from './WebhookView';

interface Props extends WebhookProps {
  active?: boolean;
  mobile?: boolean;
  openWebsite?: (url: string) => void;
}

export default function WebhookPage({ openWebsite, ...props }: Props) {
  const preview = useWebhookPreview();
  return <WebhookView {...props} preview={props.mobile && openWebsite ? { open: openWebsite } : preview} />;
}
