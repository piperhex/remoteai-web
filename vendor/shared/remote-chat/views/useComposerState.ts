import { displayError } from '../../localization/browserClient';
import { modelSelectionError } from '../../conversation/modelSelection';
import { t } from '../../localization/browserClient';
import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useChatDraft } from '../client/useChatDraft';
import { useQueueEditor } from '../client/useQueueEditor';
import { useComposerMode } from '../client/useComposerMode';
import { composerAction, CONTINUE_MESSAGE } from '../composerAction';
import { chatAttachmentDataLimit, validateUploadedFiles } from '../composerAttachments';
import { replyWithQuotes } from '../../chat/replyQuotes';
import { useChatQuotes } from './ChatQuotes';
import { useComposerAttachments } from './useComposerAttachments';
import { useComposerMenu } from './useComposerMenu';
import type { ComposerProps } from './composerProps';
import { pickChatImages } from './pickChatImages';
import { withImageFileType } from '../../chat/draftImages';
import { useComposerPaste } from './useComposerPaste';
import { fileDropError, useFileDrop } from '../../chat/useFileDrop';
import { useComposerFileReferences } from '../../chat/ChatFileReferences';
import { useReceiveWebhookDraft } from '../../webhooks/useWebhookDraft';
import { useDownloadedFileReceiver } from '../../chat/DownloadedFileContext';
import { useComposerImageAnnotations } from '../../chat/ImageAnnotations';

import { BrowserClientContext } from '../../file-preview/workspace/browserClient';

export function useComposerState(props: ComposerProps, external = false) {
  const { threadId, active, ready, sending, settingsBusy, compacting, selection, send, goals, running } = props;
  const browserClient = useContext(BrowserClientContext);
  const [pausing, setPausing] = useState(false);
  const [dictationBusy, setDictationBusy] = useState(false);
  const [error, setError] = useState('');
  const draftScope = props.draftScope ?? threadId;
  const attachments = useComposerAttachments({ threadId: draftScope, sending });
  const dropTarget = useRef<HTMLDivElement>(null);
  const quotes = useChatQuotes();
  const disabled = !ready || settingsBusy || compacting;
  const draft = useChatDraft({ threadId: draftScope, sending,
    disabled: disabled || attachments.busy || dictationBusy, selection, send,
    recovered: props.recoveredEdit, consumeRecovered: props.consumeRecoveredEdit });
  const menu = useComposerMenu({ draft, scope: `${threadId ?? ''}:${props.cwd}`, active,
    refresh: props.catalog.refresh, compact: props.compact });
  const mode = useComposerMode({
    threadId: draftScope, sending, running, enabled: !!goals, planSupported: !!props.planModeSupported,
    report: key => setError(t(key)),
    consume: () => {
      menu.close(); draft.setText(''); menu.setSelection({ start: 0, end: 0 }); menu.input.current?.focus();
    },
  });
  const hasContent = draft.hasContent || attachments.items.length > 0 || Boolean(quotes?.quotes.length);
  const queueEditor = useQueueEditor({ threadId: draftScope, queue: props.queue,
    disabled: !active || disabled || sending || draft.picking || attachments.busy || dictationBusy || hasContent,
    restore: message => {
      mode.restore(message);
      draft.restore({ ...message, attachments: [] }); attachments.restore(message.attachments ?? []);
      menu.setSelection({ start: message.text.length, end: message.text.length });
      requestAnimationFrame(() => menu.input.current?.focus());
    } });
  const addFiles = async (selected: File[]) => {
    const files = selected.map(withImageFileType);
    const images = files.filter(file => file.type.startsWith('image/'));
    const documents = files.filter(file => !file.type.startsWith('image/'));
    await Promise.all([
      images.length ? draft.addImages(remaining => pickChatImages(images, remaining)) : undefined,
      documents.length ? attachments.pick(documents) : undefined,
    ]);
  };
  const drop = useFileDrop({ target: dropTarget, scope: threadId, active,
    disabled: disabled || sending || draft.picking || attachments.busy || queueEditor.loading,
    subscribe: props.nativeFileDrop?.subscribe,
    addPaths: async (paths, current) => {
      const files = await props.nativeFileDrop!.readFiles(paths);
      if (!current()) return;
      await addFiles(files);
      if (current()) menu.input.current?.focus();
    }, addFiles, report: error => setError(displayError(fileDropError(error))) });
  const paste = useComposerPaste({ scope: threadId, active,
    busy: sending || draft.picking || attachments.busy || queueEditor.loading || drop.reading,
    readClipboardImages: props.readClipboardImages, insertText: (text, input) => {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const available = Math.max(0, input.maxLength - input.value.length + end - start);
      const inserted = input.maxLength < 0 ? text : text.slice(0, available);
      // Apply text and selection together before the paste shortcut's keyup reports the browser caret.
      input.setRangeText(inserted, start, end, 'end');
      draft.setText(input.value);
      menu.setSelection({ start: input.selectionStart, end: input.selectionEnd });
    }, addFiles });
  const busy = sending || draft.picking || attachments.busy || queueEditor.loading || paste.reading || drop.reading;
  useComposerImageAnnotations({ browser: quotes ? { client: browserClient, threadId,
    add: quote => quotes.add({ ...quote, role: 'tool' }) } : undefined, mode: props.annotationMode, scope: `${draftScope ?? ''}:${props.cwd}`,
    enabled: !!(active || props.acceptBrowserAnnotation) && !disabled && !busy && !mode.goal,
    add: draft.addAnnotatedImage,
    focus: () => menu.input.current?.focus() });
  useComposerFileReferences({ scope: `${threadId ?? ''}:${props.cwd}`,
    enabled: active && !disabled && !busy && !mode.goal, add: attachments.add,
    addQuote: quote => quotes?.add({ ...quote, role: 'tool' }) ?? false,
    focus: () => menu.input.current?.focus() });
  useDownloadedFileReceiver({ scope: JSON.stringify([draftScope, props.cwd]), add: attachments.addDownloadedFile,
    mode: !disabled && !busy && !mode.goal ? props.downloadAttachmentMode : undefined });
  const compact = !mode.current && !props.goal && !draft.text.length && !hasContent && !busy;
  const action = composerAction({ running: running && (!hasContent || external && !props.queue),
    interrupted: !!props.interrupted && !mode.current, hasDraft: hasContent });
  const actionDisabled = dictationBusy || (action === 'pause' ? !ready || pausing : disabled || busy || props.goalBusy
    || !!props.chooseAccount || Boolean(modelSelectionError(props.models, selection))
    || (!!mode.current && running) || (action === 'send' && !hasContent));
  useEffect(() => { if (active && ready && threadId) void goals?.load(threadId); }, [goals, threadId, active, ready]);
  useEffect(() => { setError(''); }, [threadId]);
  useReceiveWebhookDraft({
    active: active && !disabled && !busy && !external,
    threadId, cwd: props.cwd,
    add: file => attachments.addDownloadedFile(file, props.annotationMode ?? 'relay'),
    failed: () => setError(t('client.webhooks.draftFailed')),
    focus: () => { mode.exit(); menu.input.current?.focus(); },
  });
  useLayoutEffect(() => {
    const input = menu.input.current;
    if (!input || !active) return;
    const resize = () => {
      const viewport = input.closest<HTMLElement>('.chat-composer-content');
      const scrollTop = viewport?.scrollTop ?? 0;
      const editingEnd = document.activeElement === input && input.selectionStart === input.value.length;
      // Measuring at auto height temporarily collapses the outer scroll range.
      // Restore it after sizing, keeping the last line's padding visible while typing at the end.
      input.style.height = 'auto';
      input.style.height = `${input.scrollHeight}px`;
      input.scrollTop = 0;
      if (viewport) viewport.scrollTop = editingEnd ? viewport.scrollHeight : scrollTop;
    };
    resize();
    let width = input.clientWidth;
    const observer = new ResizeObserver(() => {
      if (input.clientWidth === width) return;
      width = input.clientWidth;
      resize();
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [draft.text, active, menu.input]);
  const previousQuoteCount = useRef(0);
  const quoteCount = quotes?.quotes.length ?? 0;
  useEffect(() => {
    const added = quoteCount > previousQuoteCount.current;
    previousQuoteCount.current = quoteCount;
    if (!added || !active) return;
    const frame = requestAnimationFrame(() => menu.input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [quoteCount, active, menu.input]);
  const submit = async () => {
    if (actionDisabled) return;
    if (action === 'pause') {
      setPausing(true);
      try { await props.interrupt(); } finally { setPausing(false); }
      return;
    }
    const message = mode.prepare(draft.text);
    if (!message) return;
    const submitted = attachments.items;
    const submittedQuotes = quotes?.quotes ?? [];
    try {
      validateUploadedFiles(submitted);
      const size = draft.images.reduce((total, image) => total + image.url.length, 0)
        + submitted.reduce((total, item) => total + (item.data?.length ?? 0), 0);
      if (size > chatAttachmentDataLimit()) throw new Error(t("client.chat.attachmentsAreTooLargeRemoveSomePhotosOrFilesAnd"));
    } catch (cause) { setError(cause instanceof Error ? cause.message : t("client.chat.couldNotSendTheFilePleaseChooseItAgain")); return; }
    setError('');
    const text = replyWithQuotes(action === 'continue' ? CONTINUE_MESSAGE : message.text, submittedQuotes);
    if (await draft.submit({ text, attachments: submitted, goalMode: message.mode === 'goal',
      planMode: message.planMode,
      continueInterrupted: action === 'continue',
      onAccepted: () => { attachments.clearSubmitted(submitted); quotes?.clear(submittedQuotes); } })) {
      mode.accepted();
    }
  };
  const removeGoal = () => {
    if (props.goal && threadId && goals) void goals.clear(threadId);
  };
  return { draft, attachments, mode, menu, queueEditor, busy, compact, action, actionDisabled, pausing,
    drop, dropTarget, dictationBusy, setDictationBusy,
    hasQuotes: Boolean(quotes?.quotes.length),
    error: error || paste.error || attachments.error || draft.error, submit, removeGoal,
    paste: paste.paste, pasteKeyDown: paste.pasteKeyDown, readingClipboard: paste.reading };
}
