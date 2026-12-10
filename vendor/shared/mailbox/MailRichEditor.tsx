import { Bold, Italic, List, ListOrdered, Underline } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { displayText as t } from '../localization/messages';
import { MAIL_FORMAT_COMMANDS, mailFormatLabels, sanitizeMailHtml, type MailFormatCommand } from './richText';

const formatIcons = { bold: Bold, italic: Italic, underline: Underline, insertUnorderedList: List,
  insertOrderedList: ListOrdered };
interface Props {
  disabled: boolean;
  autoFocus: boolean;
  initialBody?: string;
  change: (text: string, html: string) => void;
}

export function MailRichEditor({ disabled, autoFocus, initialBody, change }: Props) {
  const editor = useRef<HTMLDivElement>(null);
  const selection = useRef<Range>();
  const [active, setActive] = useState<MailFormatCommand[]>([]);
  useEffect(() => { if (editor.current && initialBody) editor.current.innerText = initialBody; }, [initialBody]);
  useEffect(() => { if (autoFocus) editor.current?.focus(); }, [autoFocus]);
  useEffect(() => {
    const remember = () => {
      const current = window.getSelection();
      if (!current?.rangeCount || !editor.current?.contains(current.getRangeAt(0).commonAncestorContainer)) return;
      selection.current = current.getRangeAt(0).cloneRange();
      setActive(MAIL_FORMAT_COMMANDS.filter(command => document.queryCommandState(command)));
    };
    document.addEventListener('selectionchange', remember);
    return () => document.removeEventListener('selectionchange', remember);
  }, []);
  const update = () => {
    if (editor.current) change(editor.current.innerText, editor.current.innerHTML);
  };
  const format = (command: MailFormatCommand) => {
    const saved = selection.current;
    editor.current?.focus();
    const current = window.getSelection();
    if (saved && current && editor.current?.contains(saved.commonAncestorContainer)) {
      current.removeAllRanges();
      current.addRange(saved);
    }
    document.execCommand(command, false);
    setActive(MAIL_FORMAT_COMMANDS.filter(item => document.queryCommandState(item)));
    update();
  };
  return <div className="mail-rich-editor">
    <div role="toolbar" aria-label={t('client.mail.formatting')} className="mail-format-tools">
      {MAIL_FORMAT_COMMANDS.map(command => {
        const Icon = formatIcons[command];
        const label = t(mailFormatLabels[command]);
        return <button type="button" key={command} aria-label={label} title={label} aria-pressed={active.includes(command)}
          disabled={disabled} onMouseDown={event => event.preventDefault()} onClick={() => format(command)}>
          <Icon size={16} aria-hidden="true" /></button>;
      })}
    </div>
    <div ref={editor} className="mail-editable mail-rich-content" role="textbox" aria-multiline="true"
      aria-label={t('client.mail.body')} data-placeholder={t('client.mail.body')} contentEditable={!disabled}
      aria-disabled={disabled} suppressContentEditableWarning onInput={update}
      onDrop={event => event.preventDefault()} onPaste={event => {
        event.preventDefault();
        const html = event.clipboardData.getData('text/html');
        if (html) document.execCommand('insertHTML', false, sanitizeMailHtml(html));
        else document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
      }} />
  </div>;
}
