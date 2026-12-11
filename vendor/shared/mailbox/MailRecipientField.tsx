import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { displayText as t } from '../localization/messages';
import { useRecipientSuggestions, type RecipientSearch } from './useRecipientSuggestions';

interface Props {
  value: string;
  change: (value: string) => void;
  disabled: boolean;
  autoFocus: boolean;
  search?: RecipientSearch;
}

export function MailRecipientField({ value, change, disabled, autoFocus, search }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (caret.current !== undefined) input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = undefined;
  });
  const suggestions = useRecipientSuggestions(value, disabled ? undefined : search);
  const [highlight, setHighlight] = useState(-1);
  const { rows, show, setCursor } = suggestions;
  useEffect(() => {
    if (highlight >= 0) document.getElementById(id + '-' + highlight)?.scrollIntoView({ block: 'nearest' });
  }, [id, highlight]);
  const close = () => { setHighlight(-1); suggestions.close(); };
  const choose = (email: string) => {
    const next = suggestions.replace(email);
    caret.current = next.cursor;
    change(next.value);
    close();
  };
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      if (rows.length) event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowDown' && !rows.length) { show(); return; }
    if (!rows.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight(event.key === 'ArrowDown' ? (highlight + 1) % rows.length
        : highlight <= 0 ? rows.length - 1 : highlight - 1);
    } else if (event.key === 'Enter' && rows[highlight]) {
      event.preventDefault(); choose(rows[highlight].email);
    }
  };
  const label = t('client.mail.to');
  return <div className="mail-recipient-field">
    <label className="mail-line-field"><span>{label}</span>
      <input ref={input} value={value} disabled={disabled} required inputMode="email" autoFocus={autoFocus}
        autoComplete="off" role={search ? 'combobox' : undefined} aria-autocomplete={search ? 'list' : undefined}
        aria-expanded={search ? !!rows.length : undefined} aria-controls={rows.length ? id : undefined}
        aria-activedescendant={rows[highlight] ? id + '-' + highlight : undefined}
        onFocus={show} onClick={show} onBlur={close} onKeyDown={keyDown}
        onSelect={event => setCursor(event.currentTarget.selectionStart ?? value.length)}
        onChange={event => {
          change(event.target.value); setCursor(event.target.selectionStart ?? event.target.value.length);
          setHighlight(-1); show();
        }} />
    </label>
    {!!rows.length && <div className="mail-recipient-options" id={id} role="listbox" aria-label={label}>
      {rows.map((row, i) => <button key={row.email} type="button" role="option" tabIndex={-1}
        id={id + '-' + i} aria-selected={i === highlight} onMouseDown={event => event.preventDefault()}
        onClick={() => choose(row.email)}>
        {row.name && <strong>{row.name}</strong>}<span>{row.email}</span>
      </button>)}
    </div>}
  </div>;
}
