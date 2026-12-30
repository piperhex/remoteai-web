import { uiText } from '../localization/uiText';
import { ThreadStatus } from '../conversation/ThreadStatus';
import styles from '../conversation/styles.module.less';
import { sessionBusy } from './hubSession';
import { useCliGui } from './context';
import type { CliSession } from './types';
import { Archive } from 'lucide-react';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';

export function CliThreadRow({ session, onSelect, web = false, mobile = false }: {
  session: CliSession; onSelect: () => void; web?: boolean; mobile?: boolean;
}) {
  const cli = useCliGui();
  if (!cli) return null;
  const selected = cli.state.origin?.id === session.id && cli.state.origin.engine === session.engine;
  const title = session.title || uiText('client.workspaceSettings.newConversation');
  return <ThreadContextMenu menu={{ items: [{ key: 'archive', label: uiText('client.cliGui.archive'),
    icon: <Archive size={14} />, disabled: cli.state.busy || session.archived || sessionBusy(session) }],
    onClick: ({ key }) => { if (key === 'archive') void cli.controller.act({
      engine: session.engine, action: 'archive', id: session.id,
    }); } }}><div data-cli-thread={session.id}
    className={web ? 'chat-thread-row' : `${styles.thread} ${selected ? styles.selected : ''}`}>
    <button type="button" className={web ? 'chat-thread' : styles.threadSelect} disabled={cli.state.busy}
      aria-label={title} aria-current={selected ? 'page' : undefined}
      onClick={() => { cli.controller.open(session); onSelect(); }}>
      <span className={web ? 'chat-grow chat-ellipsis' : styles.threadTitle}>{title}</span>
      <ThreadStatus running={session.status === 'running'} mobile={mobile}
        needsInput={(session.permissionCount ?? session.permissions.length) > 0} unread={false} />
    </button>
  </div></ThreadContextMenu>;
}
