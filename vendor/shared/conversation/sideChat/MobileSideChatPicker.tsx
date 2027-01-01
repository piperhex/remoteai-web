import { Check, ChevronDown, Shield } from 'lucide-react';
import { useRef } from 'react';
import { AdaptiveSheet } from '../../layout/AdaptiveSheet';
import { displayText, t } from '../../localization/browserClient';
import { mobileComposerLabels } from '../../remote-chat/composer';
import { ChatSettingsFields } from '../../remote-chat/views/ChatSettingsFields';
import { ChatSettingsSheet } from '../../remote-chat/views/ChatSettingsSheet';
import { ModelRefreshButton } from '../../remote-chat/views/ModelRefreshButton';
import { ACCESS_ICONS } from '../../remote-chat/views/ComposerDesktopControls';
import type { SideChatControls } from './useSideChat';
import { useSideChatPicker, type SideChatPicker } from './useSideChatPicker';
import styles from './SideChat.module.less';

function ModelList({ chat, picker }: { chat: SideChatControls; picker: SideChatPicker }) {
  const title = t('client.shared.chooseModel');
  const refresh = chat.refreshModels && <ModelRefreshButton ready={chat.canChooseModel}
    refreshModels={chat.refreshModels} />;
  return <AdaptiveSheet open presentation="bottom" className={`${styles.sheet} chat-model-sheet`} title={title}
    titleAction={refresh} onBack={picker.open} onClose={picker.open}>
    <div className={styles.panel} data-mobile>
      {picker.searchable && <input type="search" className={styles.search} placeholder={t('client.chat.searchModels')}
        aria-label={t('client.chat.searchModels')} value={picker.search}
        onChange={event => picker.setSearch(event.target.value)} />}
      <nav aria-label={title} className={styles.history}>
        {picker.matches.map(entry => <button key={entry.model} type="button"
          aria-pressed={entry.model === chat.selection.model} onClick={() => picker.choose(entry.model)}>
          <span title={entry.model}>{entry.displayName || entry.model}</span>
          {entry.model === chat.selection.model && <Check size={17} />}
        </button>)}
        {!picker.matches.length && <p>{t('client.chat.noModelsFound')}</p>}
      </nav>
    </div>
  </AdaptiveSheet>;
}

export function MobileSideChatPicker({ chat }: { chat: SideChatControls }) {
  const picker = useSideChatPicker(chat);
  const trigger = useRef<HTMLButtonElement>(null);
  const accessTrigger = useRef<HTMLButtonElement>(null);
  const { accessOption: access, pickingAccess } = picker;
  const full = access?.value === 'danger-full-access';
  const Icon = full ? Shield : access && ACCESS_ICONS[access.value];
  const { label, accessibleLabel } = mobileComposerLabels(chat.models, picker.settings, displayText);
  return <div className={styles.mobilePicker} onKeyDown={event => {
    if (event.key !== 'Escape' || !picker.visible || event.nativeEvent.isComposing) return;
    event.stopPropagation();
    if (picker.choosing) picker.open();
    else picker.close();
    const target = pickingAccess ? accessTrigger : trigger;
    target.current?.focus({ preventScroll: true });
  }}>
    {access && Icon && <button ref={accessTrigger} type="button" className={styles.access}
      aria-label={t('client.chat.access', { value1: displayText(access.label) })}
      data-full={full || undefined} disabled={!chat.canChooseAccess}
      aria-haspopup="dialog" aria-expanded={pickingAccess} onClick={picker.openAccess}>
      <Icon size={19} aria-hidden="true" />
    </button>}
    <button ref={trigger} type="button" className={styles.model} disabled={picker.disabled}
      aria-label={t('client.chat.chatSettings', { value1: accessibleLabel, value2: '' })}
      aria-haspopup="dialog" aria-expanded={picker.visible && !pickingAccess} onClick={picker.open}>
      <span><bdi>{label}</bdi></span><ChevronDown size={12} />
    </button>
    {picker.visible && <ChatSettingsSheet hideHeader onClose={picker.close}>
      <div className="chat-settings chat-settings-mobile" aria-hidden={picker.choosing}>
        <ChatSettingsFields fields={picker.fields} compact inactive={picker.choosing}
          openModel={picker.openModels} change={picker.change} />
      </div>
      {picker.choosing && <ModelList chat={chat} picker={picker} />}
    </ChatSettingsSheet>}
  </div>;
}
