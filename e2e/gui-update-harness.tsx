import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ChatProfileMenu } from '../../../shared/remote-chat/views/ChatProfileMenu';
import { createGuiToolsClient, type RemoteCliStatus } from '../../../shared/remote-chat/guiTools';
import { GuiToolUpdates, TOOL_WATCH, TOOL_UNWATCH } from '../../../shared/remote-chat/toolUpdates';
import type { GuiAccountsClient } from '../../../shared/remote-chat/guiAccounts';
import '../src/styles.css';
import '../../../shared/remote-chat/views/chat.css';

const UPDATE_CHECK_DELAY_MS = 250;

const accounts: GuiAccountsClient = {
  read: async () => ({ selection: { kind: 'none' }, choices: [], running: true }),
  select: async selection => selection, subscribe: () => () => {},
};
function Harness() {
  const mode = new URLSearchParams(location.search).get('mode');
  const [connected, setConnected] = useState(mode !== 'offline');
  const [running, setRunning] = useState(mode === 'running');
  const [operations, setOperations] = useState<object[]>([]);
  const [host] = useState(() => {
    let installed = mode === 'latest';
    let checked = false;
    let installing = false;
    let rejected = false;
    const subscribers = new Set<string>();
    const snapshot = (): RemoteCliStatus => ({
      version: installed ? '0.156.0' : '0.155.0',
      release: checked && !installed ? { version: '0.156.0', size: 100 } : null,
      installing, error: '',
      policy: mode === 'pinned' ? { mode: 'pinned', version: '0.155.0' } : undefined,
      progress: installing ? { downloaded: 50, total: 100, phase: 'downloading' } : null,
    });
    const updates: GuiToolUpdates = new GuiToolUpdates(async body => {
      setOperations(previous => [...previous, body]);
      if (mode === 'unsupported') throw new Error('unsupported');
      const watchId = String(body.watchId);
      if (body.operation === TOOL_UNWATCH) {
        subscribers.delete(watchId);
        return {};
      }
      if (body.operation !== TOOL_WATCH || (body.input as { operation: string }).operation !== 'guiCliStatus') {
        throw new Error('Unexpected subscription');
      }
      subscribers.add(watchId);
      updates.receive({ watchId, data: snapshot() });
      return { watching: true };
    });
    updates.supported = mode !== 'legacy';
    const tools = createGuiToolsClient(async <T,>(body: object): Promise<T> => {
      const input = body as { operation: string };
      setOperations(previous => [...previous, input]);
      if (mode === 'unsupported') throw new Error('请更新远程电脑上的 Remote AI 后重试。');
      if (input.operation === 'guiCliRelease') {
        await new Promise(resolve => setTimeout(resolve, UPDATE_CHECK_DELAY_MS));
        checked = true;
        return { version: '0.156.0', size: installed ? 0 : 100 } as T;
      }
      if (input.operation === 'guiCliInstall') {
        if (mode === 'failure' && !rejected) {
          rejected = true; throw new Error('远程电脑上还有任务在运行，请等任务完成后再试。');
        }
        installing = true;
      }
      return snapshot() as T;
    }, undefined, undefined, undefined, updates.watch);
    function finish() {
      if (!installing) return;
      installing = false;
      installed = true;
      for (const watchId of subscribers) updates.receive({ watchId, data: snapshot() });
    }
    return { tools, updates, finish };
  });
  useEffect(() => {
    host.updates.setConnected(connected);
    window.addEventListener('finish-installation', host.finish);
    return () => {
      window.removeEventListener('finish-installation', host.finish);
      host.updates.setConnected(false);
    };
  }, [connected, host]);
  return <main className="chat-page" style={{ padding: 20 }}>
    {mode !== 'pinned' && <>
      <button onClick={() => setConnected(value => !value)}>切换连接</button>
      <button onClick={() => setRunning(value => !value)}>切换任务</button>
    </>}
    <output data-testid="operations" hidden>{JSON.stringify(operations)}</output>
    <ChatProfileMenu client={accounts} guiTools={host.tools} ready={connected} running={running}
      deviceName="我的电脑" email="test@example.test" chooseDevice={() => {}} />
  </main>;
}
createRoot(document.getElementById('root')!).render(<Harness />);
