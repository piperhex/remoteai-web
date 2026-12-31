import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowUp, ImagePlus, LoaderCircle, Square, X } from 'lucide-react';
import { ComposerDictation } from '../../chat/dictation/ComposerDictation';
import { ComposerAccess } from '../../remote-chat/views/ComposerDesktopControls';
import { useDiffText } from '../../chat/diffText';
import { IMAGE_TYPES } from '../../chat/draftImages';
import { useFileDrop } from '../../chat/useFileDrop';
import { pickChatImages } from '../../remote-chat/views/pickChatImages';
import { useComposerPaste } from '../../remote-chat/views/useComposerPaste';
import { ModelPicker } from '../ModelPicker';
import { MobileSideChatPicker } from './MobileSideChatPicker';
import type { SideChatBrowserOptions } from './SideChatPanel';
import type { SideChatControls, SideChatView } from './useSideChat';
import styles from './SideChat.module.less';

type Props = SideChatView & SideChatBrowserOptions & { chat: SideChatControls; mobile?: boolean };

function useAttachments({ chat, visible, mode, readClipboardImages, nativeFileDrop, enhanced = true }: Props) {
  const t = useDiffText();
  const target = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const active = visible && enhanced && chat.enabled;
  const scope = chat.sideId ?? null;
  const addFiles = (files: File[]) => {
    setFailed(false);
    return chat.pick(remaining => pickChatImages(files, remaining, mode));
  };
  const paste = useComposerPaste({ active, scope, busy: !chat.canPick, keepTextInline: true,
    readClipboardImages, addFiles,
    insertText: (text, field) => {
      field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
      chat.session.draft(field.value);
    } });
  const drop = useFileDrop({ target, scope, active, disabled: !chat.canPick || paste.reading,
    subscribe: nativeFileDrop?.subscribe, addFiles, report: () => setFailed(true),
    addPaths: async (paths, current) => {
      const files = await nativeFileDrop?.readFiles(paths);
      if (files?.length && current()) await addFiles(files);
    } });
  const issue = chat.imageIssue || paste.error || (failed && t('client.chat.couldNotReadTheImagePleaseChooseItAgain'));
  return { addFiles, target, paste, drop, issue, reading: chat.picking || paste.reading || drop.reading };
}

function DraftImages({ chat }: { chat: SideChatControls }) {
  const t = useDiffText();
  if (!chat.state.images.length) return null;
  return <div className={styles.images}>
    {chat.state.images.map(({ id, url }, index) => <div key={id}>
      <img src={url} alt={t('client.chat.attachedImage', { value1: index + 1 })} />
      <button type="button" disabled={chat.state.sending}
        aria-label={t('client.chat.removeImage', { value1: index + 1 })} onClick={() => chat.removeImage(id)}>
        <X size={13} /></button>
    </div>)}
  </div>;
}

export function SideChatComposer(props: Props) {
  const { chat, connected, session, visible, activation, mobile, enhanced = true } = props;
  const { enabled, running, sideId, state, access, voice } = chat;
  const t = useDiffText();
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { paste, drop, addFiles, target, issue, reading } = useAttachments(props);
  useEffect(() => {
    if (!visible || !enabled || mobile) return;
    const frame = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [visible, enabled, sideId, activation, mobile]);
  useLayoutEffect(() => {
    const field = input.current;
    if (!visible || !field) return;
    const resize = () => {
      field.style.height = 'auto';
      field.style.height = field.scrollHeight + 'px';
    };
    resize();
    // Rotate the phone or resize the drawer without leaving the previous line breaks in the field height.
    let width = field.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (field.offsetWidth === width) return;
      width = field.offsetWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [visible, state.draft]);
  const send = () => { if (!reading && !drop.isReading()) chat.send(); };
  const imageLabel = t('client.lounge.addImage');
  return <>
    {issue && <div className={styles.issue} role="alert">{issue}</div>}
    <div ref={target} className={styles.composer} data-dragging={drop.dragging || undefined} {...drop.handlers}>
      <DraftImages chat={chat} />
      <textarea ref={input} rows={1} disabled={!enabled} readOnly={state.sending} value={state.draft}
        aria-label={t('client.sideChat.placeholder')} placeholder={t('client.sideChat.placeholder')}
        onChange={event => session.draft(event.target.value)}
        onPaste={enhanced ? paste.paste : undefined}
        onKeyDown={event => {
          if (event.key === 'Escape') return;
          event.stopPropagation();
          if (enhanced) paste.pasteKeyDown(event);
          if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing
            || event.nativeEvent.keyCode === 229 || (mobile && !event.ctrlKey && !event.metaKey)) return;
          event.preventDefault();
          send();
        }} />
      <div className={styles.actions}>
        {enhanced && <>
          <input type="file" ref={picker} hidden multiple accept={IMAGE_TYPES.join(',')}
            onChange={event => {
              const files = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = '';
              if (files.length) void addFiles(files);
            }} />
          <button type="button" className={styles.attach} aria-label={imageLabel} title={imageLabel}
            disabled={!chat.canPick || reading} onClick={() => picker.current?.click()}>
            {reading ? <LoaderCircle size={18} /> : <ImagePlus size={18} />}
          </button>
          {visible && mobile && <MobileSideChatPicker key={sideId} chat={chat} />}
          {visible && !mobile && access && <ComposerAccess key={'access-' + sideId} value={access}
            disabled={!chat.canChooseAccess} onChange={session.chooseAccess} />}
        </>}
        <div className={styles.trailing}>
          {visible && enhanced && !mobile && <ModelPicker key={sideId} models={chat.models} {...chat.selection}
            disabled={!chat.canChooseModel}
            onRetry={chat.canChooseModel ? chat.refreshModels : undefined} onChange={session.chooseModel} />}
          {voice && <ComposerDictation key={'voice-' + sideId} {...voice} mobile={mobile}
            disabled={voice.disabled || reading}
            buttonClassName={mobile ? styles.microphone : undefined}
            onText={text => {
              flushSync(() => voice.onText(text));
              requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
            }} />}
          {running ? <button type="button" className={styles.send} aria-label={t('client.sideChat.stop')}
            disabled={state.stopping || !connected} onClick={() => void session.stop()}>
            <Square fill="currentColor" size={13} /></button>
            : <button type="button" className={styles.send} aria-label={t('client.sideChat.send')}
              disabled={!chat.canSend || reading} onClick={send}>
              {state.sending ? <LoaderCircle size={17} /> : <ArrowUp size={18} />}</button>}
        </div>
      </div>
    </div>
  </>;
}
