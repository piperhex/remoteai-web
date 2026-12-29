import { cloneElement, useState, type HTMLAttributes, type ReactElement } from 'react';
import { Dropdown, type MenuProps } from 'antd';
import { FolderOpen, MoreHorizontal, Pin, PinOff, Settings, X } from 'lucide-react';
import type { MessageTranslator } from '../localization/messages';
import { ThreadContextMenu } from './ThreadContextMenu';
import styles from './ThreadContextMenu.module.less';
import { useGroupMenu } from './groups/useGroupMenu';
import { ProjectEditDialog, type ProjectEditor } from './ProjectEditDialog';
import { ProjectHoverCard, useProjectHover } from './ProjectHoverCard';

export function ProjectContextMenu({ label, chatCount, editor, pinned, removing, pinDisabled, openDisabled,
  removeDisabled, onPin, onOpen, onRemove, translate, buttonClassName, showActionButton = true, groupPath, children }: {
  label: string; pinned: boolean; removing?: boolean; pinDisabled?: boolean; openDisabled?: boolean;
  chatCount: number; editor: ProjectEditor; removeDisabled: boolean;
  onPin: () => void; onOpen?: () => void; onRemove: () => Promise<boolean>; translate: MessageTranslator;
  buttonClassName: string; showActionButton?: boolean; groupPath: string;
  children: ReactElement<HTMLAttributes<HTMLElement>>;
}) {
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const hover = useProjectHover(editing || menuOpen);
  const edit = () => { hover.close(); setEditing(true); };
  const target = { kind: 'project' as const, id: groupPath };
  const groupItems = useGroupMenu(target);
  const menu: MenuProps = { items: [
    { key: 'pin', label: translate(pinned ? 'client.conversation.unpin' : 'client.conversation.pin'),
      icon: pinned ? <PinOff size={16} /> : <Pin size={16} />, disabled: pinDisabled },
    ...(onOpen ? [{ key: 'openProject', label: translate('client.projectBrowser.openInExplorer'),
      icon: <FolderOpen size={16} />, disabled: openDisabled }] : []),
    { key: 'edit', label: translate('client.projectActions.edit'), icon: <Settings size={16} />,
      disabled: removeDisabled },
    ...groupItems,
    { type: 'divider' },
    { key: 'remove', label: translate(removing ? 'client.conversation.removing' : 'client.conversation.removeProject'),
      icon: <X size={16} />, disabled: removeDisabled },
  ], onClick: ({ key }) => {
    if (key === 'pin') onPin();
    if (key === 'openProject') onOpen?.();
    if (key === 'edit') edit();
    if (key === 'remove') void onRemove();
  } };
  return <>
    <ThreadContextMenu menu={menu} dragTarget={target} onOpenChange={setMenuOpen}>
      {cloneElement(children, hover.trigger)}
    </ThreadContextMenu>
    {showActionButton && <Dropdown trigger={['click']} overlayStyle={{ maxWidth: 400 }} onOpenChange={setMenuOpen}
      overlayClassName={styles.menu} menu={menu}>
      <button type="button" className={buttonClassName} aria-haspopup="menu"
        aria-label={translate('client.conversation.manageProject', { value1: label })}>
        <MoreHorizontal size={14} aria-hidden="true" />
      </button>
    </Dropdown>}
    {hover.anchor && <ProjectHoverCard anchor={hover.anchor} path={groupPath} label={label} chatCount={chatCount}
      pinned={pinned} pinDisabled={pinDisabled} onPin={onPin} editDisabled={removeDisabled} onEdit={edit}
      keepOpen={hover.cancel} leave={hover.leave} close={hover.close} translate={translate} />}
    {editing && <ProjectEditDialog path={groupPath} label={label} editor={editor} translate={translate}
      disabled={removeDisabled} onClose={() => setEditing(false)} onRemove={onRemove} />}
  </>;
}
