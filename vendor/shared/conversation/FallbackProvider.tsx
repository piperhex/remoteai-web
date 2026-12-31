import { Select } from 'antd';
import { antigravityDisplayName, isAntigravityAccountId } from '../accounts/antigravityAccounts';
import { uiText } from '../localization/uiText';
import type { GuiSettingsAccounts } from '../remote-chat/guiSettings';
import type { GuiAutoSwitchSettings } from './autoSwitchSettings';
import styles from './GuiAutoSwitchPanel.module.less';

type Providers = GuiSettingsAccounts['providers'];
type Props = {
  settings: GuiAutoSwitchSettings;
  providers: Providers;
  privacyMode?: boolean;
  disabled: boolean;
  update: (patch: Partial<GuiAutoSwitchSettings>) => void;
};

function modelChoices(settings: GuiAutoSwitchSettings, providers: Providers) {
  const id = settings.fallbackProviderId;
  if (!id || !isAntigravityAccountId(id)) return;
  if (settings.fallbackModel === undefined) return [];
  return providers.find(provider => provider.id === id)?.fallbackModels ?? [];
}

export function missingFallbackModel(settings: GuiAutoSwitchSettings | null, providers: Providers) {
  if (!settings?.enabled) return false;
  const models = modelChoices(settings, providers);
  return !!models && !models.includes(settings.fallbackModel ?? '');
}

function providerChoices({ settings, providers, privacyMode }: Props) {
  const options = providers.map(({ id, name, fallbackModels }) => ({
    value: id,
    label: antigravityDisplayName(id, name, !!privacyMode),
    disabled: isAntigravityAccountId(id) && (settings.fallbackModel === undefined || !fallbackModels?.length),
  }));
  const selected = settings.fallbackProviderId;
  if (selected && !options.some(option => option.value === selected)) {
    options.push({ value: selected, disabled: true,
      label: uiText('client.workspaceSettings.thePreviousFallbackProviderIsNoLongerAvailable') });
  }
  return options;
}

const dropdown = { virtual: false, classNames: { popup: { root: styles.choices } } };

export function FallbackProvider(props: Props) {
  const { settings, providers, disabled, update } = props;
  const label = uiText('client.workspaceSettings.fallbackProvider');
  const models = modelChoices(settings, providers);
  const missing = missingFallbackModel(settings, providers);
  const selectProvider = (id?: string) => {
    if (id === settings.fallbackProviderId) return;
    update({ fallbackProviderId: id ?? null, ...(settings.fallbackModel !== undefined && { fallbackModel: null }) });
  };
  return <>
    <div className={`${styles.row} ${styles.providerRow}`}>
      <div><label htmlFor="gui-auto-switch-provider">{label}</label>
        <p>{uiText('client.workspaceSettings.useTheFallbackProviderWhenNoAccountIsAvailableA')}</p></div>
      <Select {...dropdown} id="gui-auto-switch-provider" aria-label={label}
        allowClear placeholder={uiText('client.workspaceSettings.noFallbackProvider')}
        value={settings.fallbackProviderId ?? undefined} disabled={disabled}
        options={providerChoices(props)} onChange={selectProvider} />
    </div>
    {models && <div className={`${styles.row} ${styles.modelRow}`}>
      <div><label htmlFor="gui-fallback-model">{uiText('client.cliGui.model')}</label>
        {missing && <p role="alert" className={styles.warning}>{models.length
          ? uiText('client.modelFingerprint.model', { name: label })
          : uiText('client.workspaceSettings.thePreviousFallbackProviderIsNoLongerAvailable')}</p>}
      </div>
      <Select {...dropdown} id="gui-fallback-model" aria-label={uiText('client.shared.chooseModel')}
        showSearch optionFilterProp="label" status={missing ? 'warning' : undefined}
        placeholder={uiText('client.shared.chooseModel')} disabled={disabled || !models.length}
        options={models.map(value => ({ value, label: value }))}
        value={settings.fallbackModel && models.includes(settings.fallbackModel) ? settings.fallbackModel : undefined}
        onChange={(fallbackModel: string) => update({ fallbackModel })} />
    </div>}
  </>;
}
