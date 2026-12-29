import { uiText } from "../../localization/uiText";
import { isAntigravityChoice, type GuiAccountChoice } from '../../remote-chat/guiAccounts';
import type { AccountSummary } from '../GuiAccountSummary';

export function remoteAccountSummary({ current, ready, running, concurrent }: {
  current?: GuiAccountChoice; ready: boolean; running?: boolean; concurrent: boolean;
}): AccountSummary {
  const plan = current?.kind === 'account' ? current.plan : undefined;
  if (!ready) return { plan, detail: uiText('client.workspaceActions.waitingToConnectToTheComputer') };
  if (running === false) return { plan, detail: uiText('client.workspaceActions.proxyNotStarted') };
  if (concurrent && !current) return { remainingPercent: undefined };
  if (isAntigravityChoice(current)) return { detail: uiText('client.mobile.officialAccounts') };
  if (current?.accountSource === 'claudeCode') return { plan, detail: 'Claude Code' };
  if (current?.kind === 'account' && current.primaryRemainingPercent !== undefined) {
    return { plan, remainingPercent: current.primaryRemainingPercent };
  }
  // Older computers send only the description.
  return { plan, detail: current?.detail || uiText('client.workspaceActions.chooseAnAccountOnThisComputer') };
}
