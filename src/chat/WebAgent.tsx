import { AgentWindow } from '../../../../shared/chat/discovery/AgentWindow';
import type { AgentView } from '../../../../shared/chat/discovery/agentContext';
import { t } from '../../../../shared/localization/browserClient';
import type { ChatComputer } from '../../../../shared/remote-chat/devices';
import { ConnectedChat } from '../../../../shared/remote-chat/views/ConnectedChat';
import type { AuthSession } from '../types';
import { useChat } from './useChat';

interface Props { session: AuthSession; device?: ChatComputer; phone?: ChatComputer }

export function WebAgent({ session, device, phone }: Props) {
  return <AgentWindow host={JSON.stringify([device?.deviceId, phone?.deviceId])}>
    {view => device
      ? <WebConversation view={view} session={session} device={device} phone={phone} />
      : <div className="chat-empty" role="status">{t('client.discovery.selectComputer')}</div>}
  </AgentWindow>;
}

function WebConversation({ session, device, phone, view }: Props & { view: AgentView; device: ChatComputer }) {
  const chat = useChat(session, device.deviceId, view.active,
    { selected: true, phone, drafts: view.session.drafts, documentChat: true });
  return <ConnectedChat agent={view} chat={chat} active={view.active} device={device}
    devices={[]} phone={phone} scope={view.session.key} email={session.email} chooseDevice={() => {}} />;
}
