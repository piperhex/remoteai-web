import { useId, useState, type MouseEventHandler } from 'react';
import { Bold, CaseSensitive, ChevronDown, Italic, Link2, List, ListOrdered, Redo2, Undo2, Underline } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { allowedMailLink, MAIL_FORMAT_COMMANDS, mailFormatLabels, type MailFormatCommand } from './richText';

const icons = { bold: Bold, italic: Italic, underline: Underline, insertUnorderedList: List, insertOrderedList: ListOrdered };
export type EditorCommand = MailFormatCommand | 'undo' | 'redo' | 'formatBlock' | 'createLink';
export const blockLabels = { p: 'client.mail.body', h2: 'client.conversationSync.titleColumn',
  blockquote: 'client.chat.quote', pre: 'client.chat.code' } as const;
export type BlockTag = keyof typeof blockLabels;
const keepSelection: MouseEventHandler<HTMLButtonElement> = event => event.preventDefault();

interface ToolsProps {
  desktop: boolean;
  disabled: boolean;
  active: MailFormatCommand[];
  block: BlockTag;
  run: (command: EditorCommand, value?: string) => void;
}

export function MailEditorTools({ desktop, disabled, active, block, run }: ToolsProps) {
  const [expanded, setExpanded] = useState(true);
  const [linkOpen, setLinkOpen] = useState(false);
  const [address, setAddress] = useState('');
  const id = useId();
  const addressLabel = t('client.configLabels.address');
  const link = allowedMailLink(address);
  const applyLink = () => {
    if (!link || disabled) return;
    run('createLink', link); setLinkOpen(false);
  };
  return <>
    {desktop && <div className="mail-edit-commands" role="group" aria-label={t('client.chat.edit.051836')}>
      {([{ command: 'undo', Icon: Undo2, key: 'client.projectBrowser.undo' },
        { command: 'redo', Icon: Redo2, key: 'client.projectBrowser.redo' }] as const).map(({ command, Icon, key }) =>
        <button key={command} type="button" title={t(key)} aria-label={t(key)} disabled={disabled}
          onMouseDown={keepSelection} onClick={() => run(command)}><Icon size={16} /></button>)}
      <span className="mail-tool-divider" aria-hidden="true" />
      <button type="button" disabled={disabled} aria-expanded={linkOpen} aria-controls={id + '-link'}
        title={addressLabel} onMouseDown={keepSelection} onClick={() => { setAddress(''); setLinkOpen(!linkOpen); }}>
        <Link2 size={16} />{addressLabel}</button>
      <button className="mail-format-toggle" type="button" aria-expanded={expanded} aria-controls={id}
        onMouseDown={keepSelection} disabled={disabled} onClick={() => setExpanded(!expanded)}>
        <CaseSensitive size={18} />{t('client.mail.formatting')}<ChevronDown size={13} /></button>
    </div>}
    {desktop && linkOpen && <div className="mail-compose-link" id={id + '-link'}>
      <input aria-label={addressLabel} type="text" inputMode="url" autoFocus value={address} disabled={disabled}
        onChange={event => setAddress(event.target.value)} onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); setLinkOpen(false); }
          if (event.key === 'Enter') { event.preventDefault(); applyLink(); }
        }} />
      <button type="button" disabled={!link || disabled} onClick={applyLink}>{t('client.chat.apply')}</button>
      <button type="button" onClick={() => setLinkOpen(false)}>{t('client.mail.cancel')}</button>
    </div>}
    {(!desktop || expanded) && <div role="toolbar" id={id} aria-label={t('client.mail.formatting')} className="mail-format-tools">
      {desktop && <><select aria-label={t('client.mail.formatting')} value={block} disabled={disabled}
        onChange={event => run('formatBlock', event.target.value)}>
        {Object.entries(blockLabels).map(([tag, key]) => <option key={tag} value={tag}>{t(key)}</option>)}
      </select><span className="mail-tool-divider" aria-hidden="true" /></>}
      {MAIL_FORMAT_COMMANDS.map(command => {
        const Icon = icons[command];
        const label = t(mailFormatLabels[command]);
        return <button type="button" key={command} aria-label={label} title={label} aria-pressed={active.includes(command)}
          disabled={disabled} onMouseDown={keepSelection} onClick={() => run(command)}>
          <Icon size={16} aria-hidden="true" /></button>;
      })}
    </div>}
  </>;
}
