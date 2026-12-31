import { displayText as uiText } from '../../localization/messages';
import { remoteErrorText as displayError } from '../../localization/errors';
import type { DictationClient } from './client';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Popover, Tooltip } from 'antd';
import { LoaderCircle, Mic, Square, X } from 'lucide-react';
import { useDictation, useRecordingTimer } from './useDictation';
import { recordingSupported } from './recording';
import { AUDIO_FILE_ACCEPT } from './audioFile';
import styles from './ComposerDictation.module.less';

const LABELS = {
  idle: "client.dictation.voiceInput", error: "client.dictation.voiceInput",
  recording: "client.dictation.stopRecordingAndTranscribe",
  preparing: "client.dictation.preparingMicrophone", transcribing: "client.dictation.transcribing",
};

function RecordingTimer({ started, mobile }: { started: number; mobile?: boolean }) {
  const elapsed = useRecordingTimer(started, mobile);
  return <span className={styles.timer}>{elapsed}</span>;
}

function MobileRecording({ children, cancel }: { children: ReactNode; cancel: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useEffect(() => {
    const leave = () => { if (document.hidden) cancel(); };
    document.addEventListener('visibilitychange', leave);
    return () => document.removeEventListener('visibilitychange', leave);
  }, [cancel]);
  return <dialog ref={dialog} className={styles.mobile} aria-label={uiText('client.dictation.voiceInput')}
    onCancel={cancel}>{children}</dialog>;
}

export function ComposerDictation(props: {
  client: DictationClient; active: boolean; disabled: boolean;
  buttonClassName?: string;
  mobile?: boolean;
  onText: (text: string) => void; onBusyChange: (busy: boolean) => void;
}) {
  const state = useDictation(props);
  const fileInput = useRef<HTMLInputElement>(null);
  const canRecord = recordingSupported();
  const recording = state.phase === 'recording';
  const pending = state.phase === 'preparing' || state.phase === 'transcribing';
  const label = uiText(LABELS[state.phase]);
  const reset = state.cancel;
  const start = () => { reset(); void state.start(); };
  const stopFromButton = !props.mobile && recording;
  const panel = <div className={styles.panel} role={state.phase === 'error' ? 'alert' : 'status'}>
      <div className={styles.status}>
        {recording && <><span className={styles.dot} /><span>{uiText("client.dictation.recording")}</span>
          <RecordingTimer started={state.started ?? Date.now()} mobile={props.mobile} /></>}
        {state.phase === 'preparing' && <span>{uiText("client.dictation.preparingMicrophone")}</span>}
        {state.phase === 'transcribing' && <span>{uiText("client.dictation.transcribing.5e9ebc")}</span>}
        {state.phase === 'error' && <span>
          {displayError(state.error ?? 'client.dictation.transcriptionFailedPleaseRetry')}</span>}
        {!props.mobile && <button className={styles.close} type="button"
          aria-label={uiText("client.dictation.cancelVoiceInput")} onClick={reset}>
          <X size={15} />
        </button>}
      </div>
      {recording && !props.mobile && <div className={styles.hint}>
        {uiText("client.dictation.clickTheMicrophoneToFinishUpTo2Minutes")}</div>}
      {(props.mobile || state.phase === 'error') && <div className={styles.actions}>
        {props.mobile && <button type="button" onClick={reset}>{uiText('client.dictation.cancelVoiceInput')}</button>}
        {props.mobile && (recording || pending) && <button type="button" className={styles.stop}
          aria-label={uiText(LABELS.recording)} disabled={pending} onClick={state.stop}>
          {pending ? <LoaderCircle size={18} className={styles.spinner} /> : <Square size={14} fill="currentColor" />}
        </button>}
        {state.canRetry && <button type="button" onClick={state.retry}>{uiText("client.dictation.retryTranscription")}</button>}
        {state.phase === 'error' && canRecord && <button type="button" onClick={start}>
          {uiText("client.dictation.recordAgain")}</button>}
        {state.phase === 'error' && !canRecord && <button type="button" onClick={() => fileInput.current?.click()}>
          {uiText('client.dictation.chooseAudioFile')}</button>}
      </div>}
      {state.phase === 'error' && !canRecord && <div className={styles.hint}>
        {uiText('client.dictation.audioFileHint')}</div>}
    </div>;
  const control = <div className={styles.wrap}>
      <input ref={fileInput} hidden type="file" accept={AUDIO_FILE_ACCEPT} onChange={event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (file) { reset(); void state.start(file); }
      }} />
      <Tooltip title={label} open={!props.mobile && state.phase === 'idle' ? undefined : false}
        styles={{ root: { maxWidth: 400 } }}>
        <button type="button" className={props.buttonClassName ?? styles.microphone}
          aria-label={props.mobile ? uiText(LABELS.idle) : label}
          aria-pressed={stopFromButton} disabled={pending || (!stopFromButton && (props.disabled || recording))}
          onClick={stopFromButton ? state.stop : start}>
          {!props.mobile && pending && <LoaderCircle size={19} className={styles.spinner} />}
          {stopFromButton && <Square size={14} fill="currentColor" />}
          {(props.mobile || (!pending && !recording)) && <Mic size={19} strokeWidth={1.7} />}
        </button>
      </Tooltip>
    </div>;
  if (props.mobile) return <>{control}
    {state.phase !== 'idle' && <MobileRecording cancel={reset}>{panel}</MobileRecording>}
  </>;
  return <Popover open={state.phase !== 'idle'} content={panel} placement="topRight" arrow={false}
    styles={{ root: { maxWidth: 400 }, body: { padding: 0, background: 'transparent', boxShadow: 'none' } }}>
    {control}</Popover>;
}
