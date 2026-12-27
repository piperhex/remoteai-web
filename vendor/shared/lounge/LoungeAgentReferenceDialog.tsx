import { Checkbox, Modal, theme } from 'antd';
import { displayText as t } from '../localization/messages';
import { useAgentReference, type AgentReferenceDialogProps } from './useAgentReference';

export function LoungeAgentReferenceDialog(props: AgentReferenceDialogProps & { mobile?: boolean }) {
  const { token } = theme.useToken();
  const model = useAgentReference(props);
  return <Modal open centered width={400} zIndex={1700} title={t('client.discovery.referenceInAgentHub')}
    className={props.mobile ? 'lounge-agent-dialog-mobile' : undefined} closable={!props.mobile}
    onCancel={props.close} onOk={model.add} confirmLoading={model.busy}
    okText={t('client.lounge.agentAddReference')} cancelText={t('client.lounge.cancel')}>
    <div className="lounge-agent-access">
      <div className="lounge-agent-quote" style={{
        background: props.mobile ? 'var(--lounge-bg)' : token.colorFillQuaternary,
        borderInlineStartColor: props.mobile ? 'var(--lounge-blue)' : token.colorPrimary,
        borderRadius: token.borderRadius }}>
        <strong>{model.target}</strong>
        <div style={{ color: props.mobile ? 'var(--lounge-muted)' : token.colorTextSecondary }}>
          {model.sender} · {model.preview}
        </div>
      </div>
      <span>{model.access}</span>
      <Checkbox checked={model.allowSend} onChange={event => model.setAllowSend(event.target.checked)}>
        {t('client.lounge.agentSend')}
      </Checkbox>
    </div>
  </Modal>;
}
