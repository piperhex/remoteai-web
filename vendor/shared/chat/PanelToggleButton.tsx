import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Tooltip, theme } from 'antd';
import './workspaceToolbar.css';

interface Props {
  label: string;
  icon: ReactNode;
  expanded: boolean;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** Keep retained panel activity distinct from whether its contents are currently visible. */
export function PanelToggleButton({ label, icon, expanded, active = expanded, disabled, onClick }: Props) {
  const { token } = theme.useToken();
  const trigger = useRef<HTMLButtonElement>(null);
  const [hint, setHint] = useState(false);
  // The drawer may move this button away before the delayed hover callback runs.
  useEffect(() => setHint(false), [expanded]);
  return <Tooltip title={label} open={hint}
    onOpenChange={next => setHint(next && !!trigger.current?.matches(':hover'))}
    styles={{ root: { maxWidth: 400, pointerEvents: 'none' }, body: { pointerEvents: 'none' } }}>
    <Button ref={trigger} type="text" icon={icon} aria-label={label} aria-expanded={expanded}
      disabled={disabled} onClick={onClick}
      style={{ color: active ? token.colorSuccessText : undefined, backgroundColor: 'transparent' }} />
  </Tooltip>;
}
