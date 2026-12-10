import { useEffect, useRef, useState } from 'react';
import { displayText as t } from '../localization/messages';
import { MAIL_FORMAT_COMMANDS, sanitizeMailHtml, type MailFormatCommand } from './richText';
import { blockLabels, MailEditorTools, type BlockTag, type EditorCommand } from './MailEditorTools';

interface Props {
  disabled: boolean;
  autoFocus: boolean;
  desktop: boolean;
  initialBody?: string;
  change: (text: string, html: string) => void;
}

export function MailRichEditor({ disabled, desktop, autoFocus, initialBody, change }: Props) {
  const editor = useRef<HTMLDivElement>(null);
  const selection = useRef<Range>();
  const [active, setActive] = useState<MailFormatCommand[]>([]);
  const [block, setBlock] = useState<BlockTag>('p');
  useEffect(() => { if (editor.current && initialBody) editor.current.innerText = initialBody; }, [initialBody]);
  useEffect(() => { if (autoFocus) editor.current?.focus(); }, [autoFocus]);
  useEffect(() => {
    const remember = () => {
      const current = window.getSelection();
      if (!current?.rangeCount || !editor.current?.contains(current.getRangeAt(0).commonAncestorContainer)) return;
      selection.current = current.getRangeAt(0).cloneRange();
      const tag = String(document.queryCommandValue('formatBlock')).toLowerCase();
      setBlock(Object.hasOwn(blockLabels, tag) ? tag as BlockTag : 'p');
      setActive(MAIL_FORMAT_COMMANDS.filter(command => document.queryCommandState(command)));
    };
    document.addEventListener('selectionchange', remember);
    return () => document.removeEventListener('selectionchange', remember);
  }, []);
  const update = () => {
    if (editor.current) change(editor.current.innerText, editor.current.innerHTML);
  };
  const format = (command: EditorCommand, value?: string) => {
    if (disabled) return;
    const saved = selection.current;
    editor.current?.focus();
    const current = window.getSelection();
    if (saved && current && editor.current?.contains(saved.commonAncestorContainer)) {
      current.removeAllRanges();
      current.addRange(saved);
    }
    if (command === 'createLink' && value && current?.isCollapsed) {
      const anchor = document.createElement('a');
      anchor.href = value;
      anchor.textContent = value;
      document.execCommand('insertHTML', false, anchor.outerHTML);
    } else document.execCommand(command, false, value);
    if (command === 'formatBlock' && value && Object.hasOwn(blockLabels, value)) setBlock(value as BlockTag);
    setActive(MAIL_FORMAT_COMMANDS.filter(item => document.queryCommandState(item)));
    update();
  };
  return <div className="mail-rich-editor">
    <MailEditorTools desktop={desktop} disabled={disabled} active={active} block={block} run={format} />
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
