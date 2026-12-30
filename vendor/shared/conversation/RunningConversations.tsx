import { useId, useState, type CSSProperties } from 'react';
import { theme, Tooltip } from 'antd';
import { resources as desktopText } from '@remoteai/i18n/desktop';
import { ChevronUp, CircleAlert, ListVideo } from 'lucide-react';
import { RunningIndicator } from './ThreadStatus';
import { useCliGui } from '../cli-gui/context';
import { useGuiLanguage } from '../localization/useGuiLanguage';
import { uiText } from '../localization/uiText';
import { conversationTps, type ReadConversationMetrics } from '../remote-chat/conversationMetrics';
import { useConversationMetricsForThreads } from '../remote-chat/client/useConversationMetrics';
import { linkedRunningConversations, type RunningConversation } from './runningConversationEntries';
import { RunningAgentGroup } from './runningAgents/RunningAgentGroup';
import { meanTps, type ReadRunningAgents } from './runningAgents/model';
import { useRunningAgents } from './runningAgents/useRunningAgents';
import { useAgentFlyout } from './runningAgents/useAgentFlyout';
import { sessionKey } from '../cli-gui/threadLinks';
import type { Thread } from './types';
import styles from './RunningConversations.module.less';

export function RunningConversations({
  entries, threads, selected, disabled, readMetrics, readAgents, onSelect, onOpen,
}: {
  threads?: Thread[];
  entries: RunningConversation[];
  selected: string | null;
  disabled?: boolean;
  readMetrics?: ReadConversationMetrics;
  readAgents?: ReadRunningAgents;
  onSelect: (id: string) => void;
  onOpen: () => void;
}) {
  const language = useGuiLanguage();
  const cli = useCliGui();
  const { token } = theme.useToken();
  const [collapsed, setCollapsed] = useState(false);
  const listId = useId();
  const flyout = useAgentFlyout();
  const { sessions, items: linked } = linkedRunningConversations(entries, threads, cli?.state);
  const agents = useRunningAgents(!collapsed && readMetrics ? readAgents : undefined, entries.map(entry => entry.id));
  const items = linked.filter(entry => !agents.children.has(entry.metricsId ?? entry.id));
  const ids = items.flatMap(item => item.metricsId ? [item.metricsId] : []);
  const metrics = useConversationMetricsForThreads(collapsed ? undefined : readMetrics, ids);
  const speeds = items.map(item => conversationTps(item.metricsId ? metrics.get(item.metricsId) : null));
  const mean = meanTps(speeds);
  if (!items.length) return null;
  const current = cli?.state.origin ? sessionKey(cli.state.origin) : selected;
  const style = { fontSize: token.fontSize, lineHeight: token.lineHeight,
    '--running-row-height': '4em' } as CSSProperties;
  const label = uiText('client.chat.inProgress');
  return <aside className={`${styles.panel} ${collapsed ? styles.collapsed : ''}`} style={style}
    aria-label={label} data-running-conversations data-has-agents={agents.byParent.size > 0 || undefined}>
    {collapsed ? <Tooltip title={label} placement="left" styles={{ root: { maxWidth: 400 } }}>
      <button type="button" className={styles.toggle} aria-label={uiText('client.composer.expandConversationList')}
        aria-expanded={false} aria-controls={listId} onClick={() => setCollapsed(false)}>
        <ListVideo aria-hidden size="1.25em" />
      </button>
    </Tooltip> : <>
      <div className={styles.heading}><ListVideo size="1.2em" aria-hidden />
        <strong>{label}</strong><span className={styles.count}>{items.length}</span>
        {mean !== null &&
          <Tooltip title={desktopText[language]['table.conversationTpsLabel']} styles={{ root: { maxWidth: 400 } }}>
            <span className={styles.average} data-running-average>{mean.toFixed(1)} TPS</span>
          </Tooltip>}
        <button type="button" className={styles.toggle} aria-label={uiText('client.composer.collapseConversationList')}
          aria-expanded aria-controls={listId} onClick={() => { flyout.close(); setCollapsed(true); }}>
          <ChevronUp size="1.2em" aria-hidden />
        </button>
      </div>
      <div id={listId} className={styles.list} data-running-conversations-list>
        {items.map((entry, index) => {
          const children = agents.byParent.get(entry.metricsId ?? entry.id);
          return <div key={entry.id} className={styles.conversation}>
            <RunningConversationRow entry={entry} speed={speeds[index]} selected={current === entry.id}
              disabled={disabled || cli?.state.busy} onSelect={() => {
                const session = sessions.get(entry.id);
                if (session) cli?.controller.open(session);
                else { cli?.controller.showCodex(); onSelect(entry.id); }
                onOpen();
              }} />
            {children?.length ? <RunningAgentGroup key={children[0].rootTurnId} agents={children}
              receivedAt={agents.receivedAt} stale={agents.stale} flyout={flyout} /> : null}
          </div>;
        })}
      </div>
    </>}
  </aside>;
}

function RunningConversationRow({ entry, selected, speed, disabled, onSelect }: {
  entry: RunningConversation; selected: boolean; speed: number | null; disabled?: boolean; onSelect: () => void;
}) {
  const speedId = useId();
  const title = entry.title || uiText('client.chat.newChat');
  const project = entry.projectName || entry.cwd.split(/[\\/]/).filter(Boolean).at(-1);
  return <button type="button" className={styles.row} disabled={disabled} aria-label={title}
    aria-current={selected ? 'page' : undefined} aria-describedby={speed !== null ? speedId : undefined}
    onClick={onSelect}>
    {entry.needsInput ? <CircleAlert className={styles.attention}
      aria-label={uiText('client.shared.waitingForYourInput')} />
      : <RunningIndicator />}
    <Tooltip title={title} placement="left" styles={{ root: { maxWidth: 400 } }}>
      <span className={styles.text}><span className={styles.title}>{title}</span>
        {(project || speed !== null) && <span className={styles.details}>
          <span className={styles.project} data-running-project>{project}</span>
          {speed !== null && <span id={speedId} className={styles.speed}>{speed.toFixed(1)} TPS</span>}
        </span>}
      </span>
    </Tooltip>
  </button>;
}
