import { displayText } from '../../localization/browserClient';
import { useState } from 'react';
import { ComposerModeControl } from '../../conversation/ComposerModeControl';
import type { ComposerMode } from '../client/useComposerMode';
import { GOAL_STATUS, type ThreadGoal } from '../../conversation/goalTypes';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { t, useLanguage } from '../../localization/browserClient';
import { useChatSurfaceTheme } from './useChatSurfaceTheme';
import './composerGoal.css';

interface Props {
  goal?: ThreadGoal | null;
  mode?: ComposerMode;
  mobile: boolean;
  exit: () => void;
  disabled: boolean;
  remove: () => void;
  beforeOpen: () => void;
}

export function ComposerGoal({ goal, mode, mobile, exit, disabled, remove, beforeOpen }: Props) {
  useLanguage();
  const [open, setOpen] = useState(false);
  const surface = useChatSurfaceTheme();
  return <>
    <ComposerModeControl mode={mode} mobile={mobile} hasGoal={!!goal} disabled={disabled} translate={t}
      exit={exit} viewGoal={() => { beforeOpen(); setOpen(true); }} removeGoal={remove} />
    {goal && <AdaptiveSheet open={open} title={t('client.chat.goalDetails')} width={400}
      className="chat-goal-sheet" style={surface} onClose={() => setOpen(false)}>
      <div className="chat-goal-details">
        <p className="chat-goal-label">{displayText(GOAL_STATUS[goal.status])}</p>
        <p className="chat-goal-objective">{goal.objective}</p>
      </div>
    </AdaptiveSheet>}
  </>;
}
