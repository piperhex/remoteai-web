import { forwardRef, type CSSProperties, type ReactNode } from 'react';
import { theme } from 'antd';
import { Check } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { historyKey } from './archive';
import type { LoungeMessage } from './types';
import type { LoungeHistoryActions } from './useLoungeHistoryActions';
import './historyActions.css';

interface HistoryRowProps {
  actions: LoungeHistoryActions; message: LoungeMessage; children: ReactNode; className: string; restore: () => void;
}

/** Let the virtual list measure wrapped messages so the newest bubble stays reachable at narrow widths. */
export const HistorySelectableRow = forwardRef<HTMLDivElement, HistoryRowProps>(function HistorySelectableRow(
  { actions, message, children, className, restore }, ref,
) {
  const { token } = theme.useToken();
  const selected = actions.selected.has(historyKey(message));
  return <div ref={ref}
    className={`${className} lounge-history-selectable-row${actions.selecting ? ' is-selecting' : ''}`}
    style={{ '--history-selection-color': token.colorPrimary, '--history-selection-background': token.colorPrimaryBg,
      '--history-selection-check': token.colorTextLightSolid } as CSSProperties}
    data-history-key={historyKey(message)} onLoadCapture={restore}
    role={actions.selecting ? 'checkbox' : 'listitem'} tabIndex={actions.selecting ? 0 : undefined}
    aria-checked={actions.selecting ? selected : undefined} aria-disabled={actions.pending || undefined}
    aria-label={actions.selecting ? t('client.lounge.historySelectMessage', {
      account: message.sender.account, time: new Date(message.sentAt).toLocaleString(),
    }) : undefined}
    onClickCapture={event => {
      if (!actions.selecting || event.button !== 0) return;
      event.preventDefault(); event.stopPropagation(); actions.toggle(message);
    }}
    onContextMenuCapture={event => {
      if (actions.selecting) { event.preventDefault(); event.stopPropagation(); }
    }}
    onKeyDownCapture={event => {
      if (!actions.selecting || ![' ', 'Enter'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation(); actions.toggle(message);
    }}>
    {actions.selecting && <span aria-hidden className="lounge-history-checkbox">
      {selected && <Check size="1em" />}</span>}
    <div className="lounge-history-selectable-content" ref={node => { if (node) node.inert = actions.selecting; }}>
      {children}
    </div>
  </div>;
});
