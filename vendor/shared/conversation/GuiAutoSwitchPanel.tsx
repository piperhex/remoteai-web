import { Button, InputNumber, Select, Spin, Switch } from "antd";
import { ArrowLeftRight } from "lucide-react";
import { uiText } from "../localization/uiText";
import type { GuiSettingsAccounts } from '../remote-chat/guiSettings';
import { MAX_REMAINING_PERCENT, type GuiAutoSwitchSettings } from "./autoSwitchSettings";
import type { useGuiAutoSwitchSettings } from "./useGuiAutoSwitchSettings";
import { FallbackProvider } from "./FallbackProvider";
import { GuiAccountSettings } from "./GuiAccountSettings";
import styles from "./GuiAutoSwitchPanel.module.less";

type Editor = ReturnType<typeof useGuiAutoSwitchSettings>;
type PanelProps = GuiSettingsAccounts & { editor: Editor; privacyMode?: boolean };
type FieldsProps = Omit<PanelProps, 'accounts'> & { settings: GuiAutoSwitchSettings };

function SwitchRules({ settings, editor, providers, privacyMode }: FieldsProps) {
  const disabled = editor.saving || !settings.enabled;
  const threshold = uiText("client.workspaceSettings.defaultRemainingQuotaThreshold");
  const method = uiText("client.workspaceSettings.assignmentMethod");
  const methodHint = settings.mode === "concurrent"
    ? uiText("client.workspaceSettings.preferDifferentAccountsForDifferentConversationsExistingConversationsKeepTheir")
    : uiText("client.workspaceSettings.useTheCurrentAccountFirstThenChooseByPriorityWhen");
  return <div className={styles.rules}>
    <div className={styles.row}>
      <div><label htmlFor="gui-quota-exhaustion">{uiText("client.workspaceSettings.switchWhenQuotaRunsOut")}</label>
        <p>{uiText("client.guiSettings.switchToAnAvailableAccountWhenTheCurrentQuotaRuns")}</p></div>
      <Switch id="gui-quota-exhaustion" aria-label={uiText("client.workspaceSettings.switchWhenQuotaRunsOut")}
        checked={settings.switchOnQuotaExhaustion} disabled={disabled}
        onChange={(switchOnQuotaExhaustion) => editor.update({ switchOnQuotaExhaustion })} />
    </div>
    <div className={styles.row}>
      <div><label htmlFor="gui-auto-switch-threshold">{threshold}</label>
        <p>{uiText("client.guiSettings.switchBelowThisRemainingQuotaAHigherAccountThresholdTakes")}</p></div>
      <InputNumber id="gui-auto-switch-threshold" aria-label={threshold} suffix="%"
        min={0} max={MAX_REMAINING_PERCENT} precision={1} value={settings.minimumRemainingPercent}
        disabled={disabled} onChange={(value) => editor.update({ minimumRemainingPercent: value ?? 0 })} />
    </div>
    <div className={styles.row}>
      <div><label htmlFor="gui-auto-switch-mode">{method}</label><p>{methodHint}</p></div>
      <Select id="gui-auto-switch-mode" aria-label={method} value={settings.mode} disabled={disabled}
        options={[{ value: "sequential", label: uiText("client.workspaceSettings.sequentialSwitching") },
          { value: "concurrent", label: uiText("client.workspaceSettings.concurrentAssignment") }]}
        onChange={(mode: GuiAutoSwitchSettings["mode"]) => editor.update({ mode })} />
    </div>
    <FallbackProvider settings={settings} providers={providers} disabled={disabled}
      privacyMode={privacyMode} update={editor.update} />
  </div>;
}

export function GuiAutoSwitchPanel({ editor, providers, accounts, privacyMode = false }: PanelProps) {
  const { settings } = editor;
  const title = uiText("client.workspaceSettings.switchAccountsAutomatically");
  return <div className={styles.panel}>
    {editor.loading && <div className={styles.loading} role="status">
      <Spin size="small" />{uiText("client.composer.loadingSettings")}
    </div>}
    {editor.error && <div className={styles.error} role="alert"><span>{editor.error}</span>
      {!settings && <Button size="small" disabled={editor.loading}
        onClick={() => void editor.load()}>{uiText("client.terminal.retry")}</Button>}</div>}
    {settings && <>
      <div className={styles.enableCard} data-enabled={settings.enabled}>
        <span className={styles.enableIcon}><ArrowLeftRight size={21} strokeWidth={1.7} aria-hidden="true" /></span>
        <div><label htmlFor="gui-auto-switch-enabled">{title}</label>
          <p>{uiText("client.guiSettings.switchAccountsWhenNeededForFewerInterruptions")}</p></div>
        <Switch id="gui-auto-switch-enabled" aria-label={title}
          checked={settings.enabled} disabled={editor.saving} onChange={(enabled) => editor.update({ enabled })} />
      </div>
      <SwitchRules settings={settings} editor={editor} providers={providers} privacyMode={privacyMode} />
      <GuiAccountSettings settings={settings} editor={editor} accounts={accounts} privacyMode={privacyMode} />
    </>}
  </div>;
}
