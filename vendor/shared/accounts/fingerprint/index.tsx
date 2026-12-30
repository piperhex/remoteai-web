import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Button, Tooltip } from 'antd';
import { Fingerprint } from 'lucide-react';
import { uiText } from '../../localization/uiText';
import { useGuiLanguage } from '../../localization/useGuiLanguage';
import { FingerprintDialog } from './FingerprintDialog';
import type { FingerprintTransport, SourceId } from './protocol';

interface Host {
  transport: FingerprintTransport;
  host: string;
  ready: boolean;
  mask?: (email: string) => string;
}

const Open = createContext<((source?: SourceId) => void) | undefined>(undefined);

/** Pin each open dialog to its original computer, independently of background account refreshes. */
export function FingerprintProvider({ host, children }: { host?: Host; children: ReactNode }) {
  const [dialog, setDialog] = useState<{ transport: FingerprintTransport; initial?: SourceId }>();
  const transport = host?.transport;
  const open = useCallback((initial?: SourceId) => {
    if (transport) setDialog({ transport, initial });
  }, [transport]);
  useEffect(() => { setDialog(current => current?.transport === transport ? current : undefined); }, [transport]);
  return <Open.Provider value={host && open}>
    {children}
    {host && dialog?.transport === host.transport && <FingerprintDialog {...host}
      initial={dialog.initial} close={() => setDialog(undefined)} />}
  </Open.Provider>;
}

export function FingerprintButton({ source }: { source?: SourceId }) {
  useGuiLanguage();
  const open = useContext(Open);
  if (!open) return null;
  const label = uiText('client.modelFingerprint.action');
  const button = <Button size={source ? 'small' : 'middle'} className={source && 'table-icon-button'}
    aria-label={label} aria-haspopup="dialog" icon={<Fingerprint size={source ? 15 : 16} />}
    onClick={event => { event.stopPropagation(); open(source); }}>
    {!source && label}
  </Button>;
  return source ? <Tooltip title={label}>{button}</Tooltip> : button;
}
