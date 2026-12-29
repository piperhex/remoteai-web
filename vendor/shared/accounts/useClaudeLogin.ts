import { useCallback, useEffect, useRef, useState } from 'react';
import {
  claudeAccountError, type ClaudeAccountTransport, type ClaudeLoginMethod, type ClaudeLoginStatus,
} from './claudeAccounts';

export function useClaudeLogin({ transport, accountId, onSaved }: {
  transport: ClaudeAccountTransport; accountId?: string; onSaved: () => void;
}) {
  const [status, setStatus] = useState<ClaudeLoginStatus>();
  const [method, setMethod] = useState<ClaudeLoginMethod>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const generation = useRef(0);
  const currentId = useRef<string>();
  const refreshLegacy = useRef<() => void>();
  const saved = useRef(onSaved);
  saved.current = onSaved;
  const cancel = useCallback(() => {
    generation.current++;
    const loginId = currentId.current;
    currentId.current = undefined;
    // A completed/expired attempt may already be gone. Cleanup must not replace the visible result.
    if (loginId) void transport.request({ action: 'cancel', loginId }).catch(() => undefined);
  }, [transport]);
  useEffect(() => cancel, [cancel]);

  const loginId = status?.loginId;
  const pending = status && !['complete', 'failed', 'cancelled'].includes(status.status);
  useEffect(() => {
    if (!pending || !loginId) return;
    const expected = generation.current;
    let stopped = false;
    let revision = 0;
    const active = () => !stopped && generation.current === expected && currentId.current === loginId;
    const receive = (result: ClaudeLoginStatus) => {
      if (!active() || result.loginId !== loginId) return;
      revision++;
      setStatus(result);
      setError('');
      if (result.status === 'complete') {
        currentId.current = undefined;
        saved.current();
      } else if (result.status === 'failed' || result.status === 'cancelled') {
        currentId.current = undefined;
        setError(claudeAccountError(result.error));
      }
    };
    // Legacy hosts get one snapshot and another only after explicit user interaction.
    const read = () => {
      if (!active()) return;
      const request = ++revision;
      void transport.request<ClaudeLoginStatus>({ action: 'poll', loginId }).then(result => {
        if (request === revision) receive(result);
      }).catch(error => {
        if (active() && request === revision) setError(claudeAccountError(error));
      });
    };
    const fallback = () => {
      if (!active() || refreshLegacy.current) return;
      refreshLegacy.current = read;
      window.addEventListener('focus', read);
      read();
    };
    const stop = transport.watch?.<ClaudeLoginStatus>({ operation: 'claudeLogin', loginId }, result => {
      if (!active() || result.loginId !== loginId) return;
      refreshLegacy.current = undefined;
      window.removeEventListener('focus', read);
      receive(result);
    }, fallback);
    if (!transport.watch) fallback();
    return () => {
      stopped = true;
      stop?.();
      refreshLegacy.current = undefined;
      window.removeEventListener('focus', read);
    };
  }, [pending, loginId, transport]);

  const start = async (method: ClaudeLoginMethod) => {
    cancel();
    const expected = generation.current;
    setBusy(true); setError(''); setMethod(method);
    try {
      const result = await transport.request<ClaudeLoginStatus>({ action: 'start', method, accountId });
      if (generation.current !== expected) {
        void transport.request({ action: 'cancel', loginId: result.loginId }).catch(() => undefined); return;
      }
      setStatus(result);
      if (result.status === 'complete') saved.current();
      else if (result.status === 'failed' || result.status === 'cancelled') setError(claudeAccountError(result.error));
      else currentId.current = result.loginId;
    } catch (error) { if (generation.current === expected) setError(claudeAccountError(error)); }
    finally { if (generation.current === expected) setBusy(false); }
  };

  const submit = async (code: string) => {
    if (!status || busy) return;
    const expected = generation.current;
    setBusy(true); setError('');
    try {
      await transport.request({ action: 'submit', loginId: status.loginId, code });
      if (generation.current === expected) refreshLegacy.current?.();
    }
    catch (error) { if (generation.current === expected) setError(claudeAccountError(error)); }
    finally { if (generation.current === expected) setBusy(false); }
  };
  const importCurrent = async () => {
    const expected = generation.current;
    setBusy(true); setError('');
    try { await transport.request({ action: 'import' }); if (generation.current === expected) saved.current(); }
    catch (error) { if (generation.current === expected) setError(claudeAccountError(error)); }
    finally { if (generation.current === expected) setBusy(false); }
  };
  const back = () => { cancel(); setStatus(undefined); setMethod(undefined); setError(''); setBusy(false); };
  return { status, method, busy, error, start, submit, importCurrent, back };
}
