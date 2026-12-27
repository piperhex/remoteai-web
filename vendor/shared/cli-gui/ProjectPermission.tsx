import { theme } from 'antd';
import type { GuiEvent } from '../conversation/types';
import { uiText } from '../localization/uiText';
import { projectDescription } from './projectDescription';

export function projectAction(tool: string) {
  switch (tool) {
    case 'mcp__remoteai_project__project_list': return uiText('client.chat.browseFiles');
    case 'mcp__remoteai_project__project_read': return uiText('client.chat.readFile');
    case 'mcp__remoteai_project__project_write':
    case 'mcp__remoteai_project__project_edit': return uiText('client.shared.fileChanges');
    case 'mcp__remoteai_project__project_execute': return uiText('client.chat.runCommand');
    default: return tool.startsWith('mcp__remoteai_project__browser_')
      ? uiText('client.desktopChromePlugin.chromeBrowserAssistant') : undefined;
  }
}

export function projectConfirmation(event: GuiEvent) {
  const { params, method } = event;
  const name = params._meta?.tool_name;
  if (method !== 'mcpServer/elicitation/request' || params.serverName !== 'remoteai_project'
    || typeof name !== 'string') return;
  const label = projectAction('mcp__remoteai_project__' + name);
  if (!label) return;
  return { label, description: projectDescription(name, params._meta?.tool_params ?? {}) };
}

export function ProjectPermission({ label, description, remote }: {
  label: string; description?: string; remote?: boolean;
}) {
  const { token } = theme.useToken();
  return <>
    <p className={remote ? 'chat-muted' : undefined} style={{ margin: 0 }}>{label}</p>
    {description && <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', margin: 0,
      background: token.colorBgLayout, color: token.colorText }}>{description}</pre>}
  </>;
}
