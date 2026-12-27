import { useState, type HTMLAttributes, type ReactElement } from 'react';
import { message as toast } from 'antd';
import { ThreadContextMenu } from '../chat/ThreadContextMenu';
import { useCanReference } from '../chat/DiscoveryReferences';
import type { LoungeController } from './controller';
import { LoungeAgentReferenceDialog } from './LoungeAgentReferenceDialog';
import { displayText as t } from '../localization/messages';
import type { LoungeMessage } from './types';
import { copyLoungeMessage } from './clipboard';
import { MobileLoungeMessageMenu } from './MobileLoungeMessageMenu';
import { messageMenuActions } from './messageMenuActions';
import './contextMenu.css';

export interface LoungeMessageMenuActions {
  reply: (message: LoungeMessage) => void;
  direct?: () => void; block?: () => void; blocked?: boolean;
  profile?: () => void;
}

export function LoungeMessageMenu({ message, reply, children, direct, block, blocked, profile, mobile, controller }:
  LoungeMessageMenuActions & {
  message: LoungeMessage;
  mobile?: boolean;
  controller?: LoungeController;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
}) {
  const [open, setOpen] = useState(false);
  const [referencing, setReferencing] = useState(false);
  const reference = useCanReference('lounge') && !!controller;
  const [notice, holder] = toast.useMessage();
  const copy = async () => {
    try {
      await copyLoungeMessage(message);
      void notice.success({ content: t('client.lounge.messageCopied'), className: 'lounge-copy-notice' });
    } catch {
      void notice.error({ content: t('client.lounge.messageCopyFailed'), className: 'lounge-copy-notice' });
    }
  };
  const select = (key: string) => {
    setOpen(false);
    if (key === 'copy') void copy();
    else if (key === 'reference') setReferencing(true);
    else if (key === 'direct') direct?.();
    else if (key === 'block') block?.();
    else if (key === 'profile') profile?.();
    else reply(message);
  };
  const actions = messageMenuActions({ direct, block, blocked, profile, reference });
  return <>{holder}
    {mobile ? <MobileLoungeMessageMenu actions={actions} select={select}>{children}</MobileLoungeMessageMenu>
      : <ThreadContextMenu open={open} onOpenChange={setOpen} overlayClassName="lounge-context-menu"
        menu={{ items: actions.map(action => ({ ...action, label: t(action.label) })),
          onClick: ({ key }) => select(key) }}>{children}</ThreadContextMenu>}
    {referencing && reference && <LoungeAgentReferenceDialog controller={controller} message={message}
      mobile={mobile} close={() => setReferencing(false)} />}
  </>;
}
