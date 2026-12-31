import { useCallback, useEffect, useState } from 'react';
import type { GuiSettingsAccounts, GuiSettingsClient } from '../remote-chat/guiSettings';

export function useGuiSettingsAccounts(client: GuiSettingsClient) {
  const [catalog, setCatalog] = useState<GuiSettingsAccounts | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  useEffect(() => {
    let disposed = false;
    setCatalog(null);
    setFailed(false);
    void client.accounts().then(value => { if (!disposed) setCatalog(value); })
      .catch(() => { if (!disposed) setFailed(true); });
    return () => { disposed = true; };
  }, [client, attempt]);
  return { accounts: catalog?.accounts ?? [], providers: catalog?.providers ?? [],
    accountCatalog: { loading: !catalog && !failed, failed, retry } };
}
