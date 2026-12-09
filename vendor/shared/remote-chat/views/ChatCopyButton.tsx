import { t, useLanguage } from '../../localization/browserClient';
import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Toast } from 'antd-mobile';
import { copyText } from '../../clipboardFeedback';

const COPY_FEEDBACK_MS = 2000;

export function ChatCopyButton({ text, label = t("client.projectBrowser.copied"), iconOnly = false }: {
  text: string | (() => string | Promise<string>); label?: string; iconOnly?: boolean;
}) {
  useLanguage();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    let value: string;
    try {
      const source = typeof text === 'function' ? text() : text;
      value = typeof source === 'string' ? source : await source;
    }
    catch { Toast.show({ icon: 'fail', content: t('client.app.couldNotCopyPleaseTryAgain') }); return; }
    const success = await copyText(label.replace(/^(复制|Copy\s*)/, '') || t("client.chat.content"),
      value,
      { successToast: !iconOnly });
    if (iconOnly) setCopied(success);
  };
  return <button type="button" className={`chat-text-action${iconOnly ? ' chat-copy-icon' : ''}`}
    aria-label={copied ? t("client.chat.copied") : label} onClick={() => void copy()}>
    {copied ? <Check size={15} /> : <Copy size={15} />}{!iconOnly && <span>{label}</span>}
  </button>;
}
