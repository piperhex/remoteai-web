import { uiText } from "../localization/uiText";
import { useContext, useState, type ReactNode } from 'react';
import { DesktopUsageContext } from '../chat/DesktopUsageContext';
import { concurrentAccountFilter, isAntigravityChoice } from '../remote-chat/guiAccounts';
import { Input, Spin } from 'antd';
import { Search } from 'lucide-react';
import { GuiAccountGroup, type GuiAccountChoice } from './GuiAccountGroup';
import styles from './ProxyAccountPicker.module.less';

interface Props {
  choices: GuiAccountChoice[];
  disabled: boolean; loading: boolean; footer: ReactNode;
  devicePicker: ReactNode;
  onSelectAccount: (id: string) => void; onSelectProvider: (id: string) => void;
  onSelectAggregate?: (id: string) => void;
}

export function GuiAccountList(props: Props) {
  const [query, setQuery] = useState('');
  const { concurrent, usage } = useContext(DesktopUsageContext);
  const pool = concurrent ? props.choices.filter(choice => !choice.disabled)
    .filter(concurrentAccountFilter(concurrent)).map(choice => ({
      ...choice, selected: !isAntigravityChoice(choice),
      accountDetails: choice.selected && choice.accountDetails && usage
        ? { ...choice.accountDetails, primaryRemainingPercent: usage.primaryRemainingPercent }
        : choice.accountDetails,
    })) : props.choices;
  const choices = pool.filter((choice) => `${choice.name} ${choice.detail} ${choice.searchDetail ?? ''}`
    .toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <div className={styles.list} aria-busy={props.loading}>
      <GuiAccountGroup choices={choices} concurrent={!!concurrent} disabled={props.disabled} onSelect={(choice) => {
        if (choice.kind === 'account') props.onSelectAccount(choice.id);
        else if (choice.kind === 'aggregate') props.onSelectAggregate?.(choice.id);
        else props.onSelectProvider(choice.id);
      }} />
    </div>
    <div className={styles.footer}>
      <div className={styles.searchRow}>
        <Input className={styles.search} prefix={<Search size={14} />}
          placeholder={uiText("client.chat.searchAccounts")} aria-label={uiText("client.workspaceSettings.searchAccountsOrProviders")}
          value={query} allowClear onChange={(event) => setQuery(event.target.value)} />
        {props.loading && <Spin size="small" />}
        {props.devicePicker}
      </div>
      {props.footer}
    </div>
  </>;
}
