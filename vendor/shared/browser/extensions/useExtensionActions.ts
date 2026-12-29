import { useEffect, useMemo, useRef, useState } from 'react';
import type { BrowserClient } from '../automation';
import type { BrowserExtension } from './model';
import { command } from './transfer';
import { observeBrowserView } from '../viewUpdates';

export function useExtensionActions(client: BrowserClient, entries: BrowserExtension[],
  page: { tabId?: string; url?: string; active: boolean; menuOpen?: boolean }) {
  const { tabId, url, active, menuOpen } = page;
  const [result, setResult] = useState<{ scope: object; actions: BrowserExtension[] }>();
  const scope = useMemo(() => ({ supported: true }),
    [client, entries, tabId, url, active]);
  const latest = useRef(scope); latest.current = scope;
  useEffect(() => {
    if (!active || !tabId || !entries.some(entry => entry.enabled && (entry.pinned || menuOpen))) return;
    return observeBrowserView(client, { kind: 'actions', tabId }, () => command(client, { action: 'actions', tabId }),
      reply => {
        if (latest.current !== scope) return;
        scope.supported = !!reply.entries;
        if (reply.entries) setResult({ scope, actions: reply.entries });
      }, () => { /* Keep the installed extension icons when the host has no action state. */ });
  }, [client, active, entries, scope, tabId, menuOpen]);
  const forClick = async (id: string) => {
    const fallback = entries.find(entry => entry.id === id);
    if (!tabId || !scope.supported) return fallback;
    const reply = await command(client, { action: 'actions', tabId, id }).catch(() => undefined);
    if (latest.current !== scope) return;
    return reply?.entries ? reply.entries.find(entry => entry.id === id) : fallback;
  };
  return { entries: result?.scope === scope ? result.actions : entries, forClick };
}
