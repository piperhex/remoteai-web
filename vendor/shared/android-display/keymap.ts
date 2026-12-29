import { label, recall, save } from './model';
import type { Point, Size } from './protocol';

export interface Location { x: number; y: number }
export interface Mapping { source: string; target: number | Location }
export interface Keymap { enabled: boolean; bindings: Mapping[] }

export const BACK = 4;
export const MIDDLE = 'MouseMiddle';
export const RIGHT = 'MouseRight';
export const DEFAULT_KEYMAP: Keymap = { enabled: true, bindings: [{ source: MIDDLE, target: BACK }] };

// Only offer display-local keys accepted by the Android host. Home here is MOVE_HOME, never KEYCODE_HOME.
const navigation = {
  Enter: 66, Space: 62, ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22, Tab: 61, Backspace: 67,
  PageUp: 92, PageDown: 93, Escape: 111, Delete: 112, Home: 122, End: 123, Insert: 124,
};
const letters = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', (key, i) => ['Key' + key, 29 + i] as const);
const digits = Array.from('0123456789', (key, i) => ['Digit' + key, 7 + i] as const);
const keyCodes = new Map<string, number>([...Object.entries(navigation), ...letters, ...digits]);
const punctuation = {
  ',': 55, '.': 56, '`': 68, '-': 69, '=': 70, '[': 71, ']': 72, '\\': 73, ';': 74, "'": 75, '/': 76, '@': 77, '+': 81,
};
const allowed = new Set([BACK, 23, ...keyCodes.values(), ...Object.values(punctuation)]);
const symbols: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';',
  Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/',
  NumpadEnter: 'NumpadEnter', NumpadAdd: 'Numpad+', NumpadSubtract: 'Numpad-', NumpadMultiply: 'Numpad*',
  NumpadDivide: 'Numpad/', NumpadDecimal: 'Numpad.',
};

export function androidKey(key: string) {
  if (key === 'Escape') return BACK;
  if (key === ' ') return navigation.Space;
  if (/^[a-z]$/i.test(key)) return keyCodes.get('Key' + key.toUpperCase());
  if (/^[0-9]$/.test(key)) return keyCodes.get('Digit' + key);
  if (Object.hasOwn(navigation, key)) return keyCodes.get(key);
}

export function sourceName(source: string) {
  if (source === MIDDLE) return label('middleButton');
  if (source === RIGHT) return label('rightButton');
  return symbols[source] ?? source.replace(/^(Key|Digit)/, '');
}

export function androidKeyOptions() {
  return [
    { value: BACK, label: label('back') },
    { value: 23, label: label('dpadCenter') },
    ...Array.from(keyCodes, ([source, value]) => ({ value, label: sourceName(source) })),
    ...Object.entries(punctuation).map(([label, value]) => ({ value, label })),
  ];
}

function isSource(code: string) {
  if (code === 'Tab' || code === 'Escape') return false;
  return keyCodes.has(code) || Object.hasOwn(symbols, code) || /^(F([1-9]|1[0-2])|Numpad[0-9])$/.test(code)
    || code === MIDDLE || code === RIGHT;
}

export function keyboardSource(event: KeyboardEvent) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !isSource(event.code)) return;
  return event.code;
}

export function mouseSource(button: number) {
  if (button === 1) return MIDDLE;
  if (button === 2) return RIGHT;
}

export function screenPoint({ x, y }: Location, { width, height }: Size): Point {
  return { width, height, x: Math.min(width - 1, Math.floor(x * width)),
    y: Math.min(height - 1, Math.floor(y * height)) };
}

function valid({ source, target }: Mapping) {
  if (typeof source !== 'string' || !isSource(source)) return false;
  if (typeof target === 'number') return allowed.has(target);
  const ratio = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;
  return !!target && ratio(target.x) && ratio(target.y);
}

export function loadKeymap(key: string): Keymap {
  const raw = recall(key);
  if (!raw) return DEFAULT_KEYMAP;
  try {
    const { enabled, bindings }: Keymap = JSON.parse(raw);
    if (typeof enabled === 'boolean' && Array.isArray(bindings) && bindings.every(valid)
      && new Set(bindings.map(item => item.source)).size === bindings.length) return { enabled, bindings };
  } catch { /* A malformed local preference must never send an unsupported command to the host. */ }
  return DEFAULT_KEYMAP;
}

export function saveKeymap(key: string, keymap: Keymap) {
  const value = JSON.stringify(keymap);
  save(key, value);
  return recall(key) === value;
}
