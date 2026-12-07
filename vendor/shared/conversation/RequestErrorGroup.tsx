import { ChevronDown } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';
import { uiText } from '../localization/uiText';
import type { EarlierRequestError } from './turnMessageGroups';
import styles from './RequestErrorNotice.module.less';

interface Props {
  earlier?: EarlierRequestError[];
  children: ReactNode;
  renderEarlier: (entry: EarlierRequestError) => ReactNode;
}

/** Keep the latest notice and its retry action usable in either disclosure state. */
export function RequestErrorGroup({ earlier, children, renderEarlier }: Props) {
  const [expanded, setExpanded] = useState(false);
  if (!earlier?.length) return children;
  return <div data-error-group className={styles.group}>
    <div className={styles.groupHeader}>
      <button type="button" data-error-group-toggle className={styles.groupToggle} aria-expanded={expanded}
        title={uiText(expanded ? 'client.chat.collapse' : 'client.chat.expand')}
        onClick={() => setExpanded(value => !value)}>
        <ChevronDown size={14} aria-hidden="true" />×{earlier.length + 1}
      </button>
      <div className={styles.latest}>{children}</div>
    </div>
    {expanded && <div className={styles.earlier}>{earlier.map(entry =>
      <Fragment key={JSON.stringify([entry.turn.id, entry.record.id])}>{renderEarlier(entry)}</Fragment>)}</div>}
  </div>;
}
