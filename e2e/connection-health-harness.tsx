import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChatConnectionHealth } from '../../../shared/remote-chat/views/ChatConnectionHealth';
import { ConnectionAttempts } from '../../../shared/remote-chat/connectionAttempts';
import type { DirectTransport } from '../../../shared/remote-chat/protocol';
import { ApplicationTypography } from '../../../shared/appearance/ApplicationTypography';
import { saveGlobalFontSize } from '../../../shared/appearance/fontSize';
import { setLanguage } from '../../../shared/localization/browserLanguage';
import { initialChatState, type ChatState } from '../../../shared/remote-chat/client/types';
import { WebLocaleProvider } from '../src/i18n/WebLocaleProvider';
import { setThemeMode } from '../src/theme/preference';
import '../src/styles.css';

const params = new URLSearchParams(location.search);
setLanguage('zh');
setThemeMode(params.has('dark') ? 'dark' : 'light');
saveGlobalFontSize(Number(params.get('font') ?? 14));
const attempts = new ConnectionAttempts();
const address = { host: '2001:db8:1234:5678:abcd:ef01:2345:6789', port: 65535, protocol: 'tcp' } as const;
const directEndpoints: ChatState['directEndpoints'] = params.has('unknown') ? undefined : {
  local: { host: '192.168.1.4', port: 45678, protocol: 'udp' },
  localPublic: params.has('confirmed') ? { host: '203.0.113.8', port: 54321, protocol: 'udp' } : undefined,
  remote: { ...address, protocol: 'udp' },
};

function selectTransport(transport: DirectTransport) {
  attempts.mode('direct', directEndpoints, transport);
  attempts.directEndpoints(directEndpoints, transport);
  attempts.beginDirect(true, transport === 'rtc' ? 'mesh' : 'rtc');
}

function addHistory() {
  attempts.openRelay('wss://example.test:9443/device-chat?token=private');
  attempts.beginDirect();
  attempts.mode('relay');
  for (let offset = 0; offset < 4; offset++) {
    const endpoints = { remote: { ...address, port: address.port - offset } };
    attempts.addressAttempt({ kind: 'checking', endpoints });
    attempts.addressAttempt({ kind: 'unreachable', endpoints });
  }
  attempts.mode('direct', directEndpoints, 'mesh');
}

function dual(retry: boolean) {
  attempts.setDirectPaths([
    { id: 1, transport: 'rtc', state: 'connected', rttMs: 18, endpoints: directEndpoints },
    { id: 2, transport: 'mesh', state: retry ? 'retry' : 'connected', rttMs: 31,
      endpoints: { local: { ...address, port: 41325 }, remote: { ...address, host: '203.0.113.12' } } },
  ]);
}
function outage() {
  attempts.setDirectPaths([{ id: 1, transport: 'both', state: 'retry' }, { id: 2, transport: 'both', state: 'retry' }]);
}
export const connectionHealthFixture = { addHistory, setLanguage, selectTransport, dual, outage };
Object.assign(window, { connectionHealthFixture });

function Harness() {
  const direct = params.has('direct');
  const [state, setState] = useState<ChatState>({ ...initialChatState(), mode: direct ? 'direct' : 'relay', ready: true,
    directEndpoints,
    publicEndpoints: {
      local: [{ host: '203.0.113.8', port: 42123, protocol: 'udp' }],
      remote: [{ host: '2001:db8:1234:5678:abcd:ef01:2345:6789', port: 65535, protocol: 'tcp' }],
    } });
  return <ChatConnectionHealth attempts={attempts} state={state} device={{ online: true }}
    close={() => setState(direct ? { ...state, mode: 'relay' } : { ...initialChatState(), connecting: true })}
    reconnect={() => undefined} />;
}

createRoot(document.getElementById('root')!).render(<ApplicationTypography>
  <WebLocaleProvider><Harness /></WebLocaleProvider>
</ApplicationTypography>);
