import { Lightbulb, Target, X } from 'lucide-react';
import type { MessageKey } from '../localization/messages';
import type { ComposerMode } from '../remote-chat/client/useComposerMode';
import styles from './ComposerModeControl.module.less';

interface Props {
  mode?: ComposerMode;
  hasGoal: boolean;
  disabled: boolean;
  mobile?: boolean;
  translate: (key: MessageKey) => string;
  exit: () => void;
  viewGoal: () => void;
  removeGoal: () => void;
}

/** Keep the compact control outside the scrolling draft on every browser surface. */
export function ComposerModeControl({ mode, hasGoal, disabled, mobile, translate, exit, viewGoal, removeGoal }: Props) {
  if (!mode && !hasGoal) return null;
  const saved = !mode && hasGoal;
  const plan = mode === 'plan';
  const Icon = plan ? Lightbulb : Target;
  const label = translate(plan ? 'client.composer.plan' : 'client.chat.goal');
  const exitKey = plan ? 'client.composer.exitPlan' : 'client.composer.exitGoal';
  const action = translate(saved ? 'client.chat.viewGoal' : exitKey);
  return <div className={styles.mode} data-composer-mode={plan ? 'plan' : 'goal'} data-mobile={mobile || undefined}>
    <button type="button" title={action} aria-label={action} aria-haspopup={saved ? 'dialog' : undefined}
      disabled={!saved && disabled} onPointerDown={event => event.preventDefault()} onClick={saved ? viewGoal : exit}>
      <Icon aria-hidden="true" size={16} />
      <span>{label}</span>
    </button>
    {saved && <button type="button" aria-label={translate('client.mobile.removeGoal')}
      disabled={disabled} onPointerDown={event => event.preventDefault()} onClick={removeGoal}>
      <X aria-hidden="true" size={mobile ? 16 : 13} />
    </button>}
  </div>;
}
