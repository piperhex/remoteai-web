import { useLayoutEffect, useRef, useState } from 'react';
import { Toast } from 'antd-mobile';
import { t } from '../../../../shared/localization/browserClient';
import { getActiveSession, getSessionEpoch, pollAccountOAuth, refreshSession, startAccountOAuth } from '../api';
import { watchAccountAuthorization, type AuthorizationCheck } from '../../../../shared/realtime/accountAuthorization';

interface AuthorizationOptions {
  open: boolean;
  onClose: () => void;
  onAdded: () => Promise<void>;
}

type Authorization = Awaited<ReturnType<typeof startAccountOAuth>>;

function checkError(error: unknown) {
  const content = error instanceof Error ? error.message : t('client.app.couldNotCheckAuthorization');
  Toast.show({ icon: 'fail', content });
}

export function useAccountAuthorization({ open, onAdded, onClose }: AuthorizationOptions) {
  const [oauth, setOauth] = useState<Authorization | null>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState<AuthorizationCheck | null>(null);
  const starting = useRef<Promise<Authorization>>();
  const callbacks = useRef({ onAdded, onClose });
  useLayoutEffect(() => { callbacks.current = { onAdded, onClose }; }, [onAdded, onClose]);
  useLayoutEffect(() => {
    if (!open) {
      setOauth(null);
      setBusy(false);
    }
    return () => { starting.current = undefined; };
  }, [open]);

  useLayoutEffect(() => {
    setManual(null);
    if (!open || !oauth) return;
    const session = getActiveSession();
    if (!session) return;
    const epoch = getSessionEpoch();
    const accessToken = () => getSessionEpoch() === epoch ? getActiveSession()?.accessToken : undefined;
    return watchAccountAuthorization({
      baseUrl: session.baseUrl, sessionId: oauth.sessionId, embedded: false, expiresIn: oauth.expiresIn,
      accessToken, recoverAuthentication: async token => {
        if (token && accessToken() === token) await refreshSession();
      },
      checkStatus: () => pollAccountOAuth(oauth.sessionId),
      manual: setManual,
      checkError,
    }, result => {
      setOauth(null);
      if (result.status === 'complete') {
        Toast.show({ icon: 'success', content: t('client.app.accountAdded') });
        const actions = callbacks.current;
        actions.onClose();
        void actions.onAdded().catch(checkError);
      } else {
        Toast.show({ icon: 'fail', content: result.message || t('client.app.authorizationFailedPleaseTryAgain') });
      }
    });
  }, [open, oauth]);

  const beginOAuth = async () => {
    if (!open || oauth || starting.current) return;
    const request = startAccountOAuth();
    starting.current = request;
    setBusy(true);
    try {
      const result = await request;
      if (starting.current === request) setOauth(result);
    } catch (error) {
      if (starting.current !== request) return;
      const content = error instanceof Error ? error.message : t('client.app.couldNotStartAuthorization');
      Toast.show({ icon: 'fail', content });
    } finally {
      if (starting.current === request) {
        starting.current = undefined;
        setBusy(false);
      }
    }
  };
  return { oauth, busy, beginOAuth, manual };
}
