import { Button, Spin } from 'antd';
import { uiText } from '../localization/uiText';
import type { GuiSettingsClient } from '../remote-chat/guiSettings';
import { GuiAutoSwitchPanel } from './GuiAutoSwitchPanel';
import { missingFallbackModel } from './FallbackProvider';
import { useGuiAutoSwitchSettings } from './useGuiAutoSwitchSettings';
import { useGuiSettingsAccounts } from './useGuiSettingsAccounts';
import styles from './GuiAutoSwitchPanel.module.less';

export function RemoteAutoSwitchSettings({ client }: { client: GuiSettingsClient }) {
  const editor = useGuiAutoSwitchSettings(client.autoSwitch);
  const { accounts, providers, accountCatalog } = useGuiSettingsAccounts(client);
  if (accountCatalog.loading) return <Spin />;
  if (accountCatalog.failed) return <div className={styles.error} role="alert">
    {uiText('client.workspaceActions.couldNotLoadSettingsPleaseTryAgain')}
    <Button onClick={accountCatalog.retry}>{uiText('client.terminal.retry')}</Button>
  </div>;
  const canSave = editor.dirty && !editor.loading && !missingFallbackModel(editor.settings, providers);
  return <div className={styles.remote}>
    <div className={styles.content}>
      <GuiAutoSwitchPanel editor={editor} providers={providers} accounts={accounts} />
    </div>
    <div className={styles.footer}>
      <span>{uiText(editor.dirty ? 'client.guiSettings.accountSettingsHaveUnsavedChanges'
        : 'client.guiSettings.clickSaveToApplyAccountChanges')}</span>
      <Button type="primary" loading={editor.saving} disabled={!canSave}
        onClick={() => void editor.save(accounts.map(account => account.id))}>
        {uiText('client.projectBrowser.save')}
      </Button>
    </div>
  </div>;
}
