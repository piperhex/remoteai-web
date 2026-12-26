import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useStandaloneLink } from '../browser/useStandaloneLink';
import { copyText } from '../clipboard';
import { randomUUID } from '../crypto/randomUUID';
import { displayText as t } from '../localization/messages';
import { copyNoteCode, editorMessage, editorSettings, noteDocument } from './document';
import { currentCopy } from './model';
import { browserMarkdown } from './browserFiles';
import { matchesShortcut } from './shortcuts';
import { useEditorReload } from './useEditorReload';
import type { NotesView } from './useNotes';
import scrollbar from './editorScrollbar.less?inline';

function editorSource() {
  const asset = import.meta.env.NOTE_EDITOR_ASSET ?? 'assets/notes/editor.js';
  const url = new URL(import.meta.env.BASE_URL + asset, document.baseURI).href;
  return noteDocument({ url, nonce: randomUUID().replaceAll('-', ''), scrollbar });
}

function settings(host: HTMLIFrameElement, language: NotesView['language']) {
  const root = document.documentElement;
  const dark = root.dataset.theme === 'dark' || root.classList.contains('dark') || root.dataset.themeMode === 'dark';
  const style = getComputedStyle(host);
  const color = (key: string) => style.getPropertyValue('--note-' + key).trim();
  return { ...editorSettings(language, dark, parseFloat(style.fontSize)), family: style.fontFamily,
    palette: { paper: color('paper'), ink: color('ink'), muted: color('muted'),
      accent: color('accent'), line: color('line') } };
}

function shortcutFromPage(event: KeyboardEvent, view: NotesView, host: HTMLIFrameElement) {
  if (!view.active || view.dialog || event.defaultPrevented) return;
  if (!event.ctrlKey && !event.metaKey && !event.altKey) return;
  const target = event.target;
  if (target !== document.body) {
    if (!(target instanceof Element) || !host.closest('.notes-page')?.contains(target)) return;
    if (target.closest('input:not(.notes-name), textarea, select, [contenteditable=true]')) return;
  }
  const shortcuts = view.library.options.preferences.shortcuts();
  const assigned = Object.values(shortcuts).some(key => matchesShortcut(event, key));
  const find = !assigned && (matchesShortcut(event, 'Ctrl+F') || matchesShortcut(event, 'Cmd+F'));
  const type = find ? 'find' : (['toggle', 'table'] as const).find(action => matchesShortcut(event, shortcuts[action]));
  if (!type) return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) host.contentWindow?.postMessage({ type }, '*');
}

export function BrowserEditor({ view, mobile, nativeDrop }: { view: NotesView; mobile: boolean; nativeDrop: boolean }) {
  const { library, language } = view;
  const frame = useRef<HTMLIFrameElement>(null);
  const request = useCallback((id: number) => {
    frame.current?.contentWindow?.postMessage({ type: 'bookmark', request: id }, '*');
  }, []);
  const layout = language + mobile;
  const { frame: current, receive: bookmark, markReady } = useEditorReload(layout, view.active, request);
  const openLink = useStandaloneLink('notes');
  const latest = useRef({ view, openLink });
  latest.current = { view, openLink };
  const html = useMemo(editorSource, []);
  useLayoutEffect(() => {
    // Removing a focused iframe leaves the parent document with no focused browsing context.
    if (!current.position?.selection || document.activeElement !== document.body) return;
    if (latest.current.view.active && !latest.current.view.dialog && !document.hidden) {
      frame.current?.focus({ preventScroll: true });
    }
  }, [current]);
  useLayoutEffect(() => {
    const host = frame.current!;
    const key = library.editorKey;
    const { preferences } = library.options;
    const send = (initial: boolean) => {
      if (library.editorKey !== key || !library.selected) return;
      const resume = active() && document.activeElement === host && !document.hidden;
      const content = initial ? { markdown: currentCopy(library.selected)?.markdown, mode: preferences.mode(),
        position: current.position, resume,
        splitRatio: preferences.splitRatio(mobile), shortcuts: preferences.shortcuts(),
        writing: preferences.writing() } : {};
      const dropLabel = nativeDrop ? undefined : t('client.notes.drop');
      const message = { type: 'render', ...settings(host, language), mobile, dropLabel, ...content };
      host.contentWindow?.postMessage(message, '*');
    };
    const active = () => host.isConnected && library.editorKey === key &&
      latest.current.view.active && !latest.current.view.dialog;
    const receive = (event: MessageEvent) => {
      if (event.origin !== 'null' || event.source !== host.contentWindow || library.editorKey !== key) return;
      if (event.data?.type === 'drop' && !nativeDrop && active()) {
        const files: unknown = event.data.files;
        if (Array.isArray(files) && files.every(file => file instanceof File)) {
          void latest.current.view.files.importFiles(async () => browserMarkdown(files));
        }
        return;
      }
      const data = editorMessage(event.data);
      if (data?.type === 'bookmark') bookmark(data);
      if (data?.type === 'openLink' && active()) void latest.current.openLink?.(data.url, active);
      if (data?.type === 'ready') {
        markReady();
        send(true);
      }
      if (data?.type === 'failed') library.notify('invalid');
      if (data?.type === 'save') void library.refresh();
      if (data?.type === 'copyCode' && active()) {
        void copyNoteCode(copyText, data.text).then(copied => {
          if (active()) host.contentWindow?.postMessage({ type: 'codeCopyResult', copied }, '*');
        });
      }
      if (data?.type === 'copyTable') void latest.current.view.copyText(copyText, data.markdown);
      if (data?.type === 'mode') preferences.saveMode(data.mode);
      if (data?.type === 'writing') preferences.saveWriting(data.writing);
      if (data?.type === 'split') preferences.saveSplitRatio(mobile, data.ratio);
      if (data?.type === 'shortcuts') preferences.saveShortcuts(data.shortcuts);
      if (data?.type === 'input') library.edit({ markdown: data.markdown });
    };
    const keydown = (event: KeyboardEvent) => shortcutFromPage(event, latest.current.view, host);
    const observer = new MutationObserver(() => send(false));
    observer.observe(document.documentElement, { attributes: true });
    window.addEventListener('message', receive);
    window.addEventListener('keydown', keydown, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('message', receive);
      window.removeEventListener('keydown', keydown, true);
    };
  }, [library, language, mobile, nativeDrop, current, bookmark, markReady]);
  return <iframe key={current.layout} title={t('client.notes.editor')} className="notes-editor" ref={frame}
    sandbox="allow-scripts" srcDoc={html} />;
}
