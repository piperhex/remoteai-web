import type { Control } from './protocol';

export type InputNotice = 'inputUnavailable' | 'inputTooLong' | 'editUnconfirmed';

const MAX_COMMIT_BYTES = 4096;
const encoder = new TextEncoder();
export const fitsCommit = (text: string) => encoder.encode(text).byteLength <= MAX_COMMIT_BYTES;

/** Windows can report the first key of a composition before compositionstart. Let the IME
 * consume it and all its candidate-selection keys, including Space, Enter and Escape. */
export function imeKey(event: KeyboardEvent) {
  return event.isComposing || event.keyCode === 229 || event.key === 'Process'
    || (event.target instanceof HTMLTextAreaElement && event.target.dataset.composing === 'true');
}

export function localTextKey(event: KeyboardEvent) {
  if (event.getModifierState('AltGraph')) return true;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') return true;
  return !event.ctrlKey && !event.metaKey && Array.from(event.key).length === 1;
}

/** Keep the candidate window beside the tapped field, within the visible player even at high zoom. */
export function placeIme(ime: HTMLTextAreaElement, event: PointerEvent) {
  const rect = ime.parentElement?.getBoundingClientRect();
  if (!rect) return;
  ime.style.setProperty('--input-left', event.clientX - rect.left + 'px');
  ime.style.setProperty('--input-top', event.clientY - rect.top + 'px');
}

interface ImeOptions {
  computer: boolean;
  signal: AbortSignal;
  send: (event: Control) => void;
  notice: (key?: InputNotice) => void;
}

export function bindIme(ime: HTMLTextAreaElement, { computer, signal, send, notice }: ImeOptions) {
  const options = { signal };
  let composing = false;
  const cancel = () => {
    composing = false;
    delete ime.dataset.composing;
    ime.value = '';
  };
  const commit = (text: string) => {
    if (!text || document.activeElement !== ime) return;
    if (computer) {
      if (!fitsCommit(text) || text.includes('\0')) return notice('inputTooLong');
      send({ kind: 'commit', text });
      return;
    }
    // Legacy scrcpy text controls are limited to 300 UTF-8 bytes. Never split a code point.
    const characters = Array.from(text);
    for (let i = 0; i < characters.length; i += 64) {
      send({ kind: 'text', text: characters.slice(i, i + 64).join('') });
    }
  };
  ime.addEventListener('compositionstart', () => {
    composing = true;
    ime.dataset.composing = 'true';
  }, options);
  ime.addEventListener('compositionend', event => {
    if (composing) commit(event.data);
    cancel();
  }, options);
  ime.addEventListener('input', event => {
    if (composing || (event as InputEvent).isComposing) return;
    const kind = (event as InputEvent).inputType;
    if (computer && (kind === 'insertText' || kind === 'insertReplacementText')) commit(ime.value);
    ime.value = '';
  }, options);
  ime.addEventListener('paste', event => {
    event.preventDefault();
    if (computer && !composing) commit(event.clipboardData?.getData('text/plain') ?? '');
  }, options);
  ime.addEventListener('blur', cancel, options);
  window.addEventListener('blur', cancel, options);
  signal.addEventListener('abort', cancel, { once: true });
  return () => {
    if (!composing) return;
    // A tap can move Android focus without moving DOM focus. End the old composition first.
    cancel();
    ime.blur();
  };
}
