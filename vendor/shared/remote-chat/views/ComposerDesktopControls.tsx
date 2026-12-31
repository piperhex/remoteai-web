import { displayText } from '../../localization/browserClient';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Popover } from 'antd';
import { Check, Hand, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ACCESS_OPTIONS } from '../composer';
import { t, useLanguage } from '../../localization/browserClient';
import { UsageAmounts } from '../../chat/UsageAmounts';
import { ComposerContext } from './ComposerContext';
import type { ComposerProps } from './composerProps';
import type { ConversationMetrics } from '../conversationMetrics';
import type { AccessMode } from '../../conversation/types';
import './composerAccess.css';

export const ACCESS_ICONS = { 'read-only': Hand, 'workspace-write': ShieldCheck, 'danger-full-access': ShieldAlert };

function moveAccessFocus(event: KeyboardEvent<HTMLDivElement>) {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]'));
  const current = options.indexOf(document.activeElement as HTMLButtonElement);
  let next = (current + (event.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length;
  if (event.key === 'Home') next = 0;
  if (event.key === 'End') next = options.length - 1;
  event.preventDefault();
  options[next]?.focus();
}

export function ComposerAccess({ value, disabled, onChange, beforeOpen }: {
  value: AccessMode; disabled: boolean; onChange: (access: AccessMode) => void; beforeOpen?: () => void;
}) {
  useLanguage();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const keyboard = useRef(false);
  const close = () => { setOpen(false); trigger.current?.focus(); };
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  useEffect(() => {
    if (!open || !keyboard.current) return;
    const frame = requestAnimationFrame(() => {
      menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  const selected = ACCESS_OPTIONS.find(option => option.value === value) ?? ACCESS_OPTIONS[1];
  const Icon = ACCESS_ICONS[selected.value];
  const content = <div className="chat-composer-access-menu" onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  }}>
    <div className="chat-composer-access-heading">{t("client.chat.howShouldActionsBeApproved")}</div>
    <div role="menu" ref={menu} aria-label={t("client.shared.access")} onKeyDown={moveAccessFocus}>
      {ACCESS_OPTIONS.map(option => {
        const OptionIcon = ACCESS_ICONS[option.value];
        return <button type="button" role="menuitemradio" key={option.value}
          aria-checked={option.value === value} disabled={disabled}
          className={option.value === 'danger-full-access' ? 'is-full-access' : undefined}
          onClick={() => { onChange(option.value); close(); }}>
          <OptionIcon size={16} aria-hidden="true" />
          <span><span>{displayText(option.label)}</span><small>{displayText(option.description)}</small></span>
          {value === option.value && <Check size={16} aria-hidden="true" />}
        </button>;
      })}
    </div>
  </div>;
  return <Popover trigger="click" placement="topLeft" arrow={false} open={open && !disabled} content={content}
    onOpenChange={next => { if (next) beforeOpen?.(); setOpen(next); }}
    styles={{ root: { maxWidth: 400 }, body: { padding: 0, borderRadius: 12, overflow: 'hidden' } }}>
    <button ref={trigger} type="button" className={`chat-composer-access${selected.value === 'danger-full-access'
      ? ' is-full-access' : ''}`} disabled={disabled} aria-haspopup="menu" aria-expanded={open && !disabled}
      aria-label={t("client.chat.access", { value1: displayText(selected.label) })}
      onPointerDown={() => { keyboard.current = false; }}
      onKeyDown={event => {
        keyboard.current = true;
        if (open && event.key === 'Escape') { event.stopPropagation(); close(); }
      }}>
      <Icon size={16} aria-hidden="true" /><span>{displayText(selected.label)}</span>
    </button>
  </Popover>;
}

export function ComposerDesktopStatus({ props, beforeOpen, metrics }: {
  props: ComposerProps; beforeOpen: () => void;
  metrics: ConversationMetrics | null;
}) {
  useLanguage();
  return <div className="chat-composer-status">
    <div className="chat-composer-usage" role="group" aria-label={t('client.chatQuota.currentUsage')}>
      <ComposerContext key={props.threadId} tokenUsage={props.tokenUsage} threadId={props.threadId}
        contextSettings={props.contextSettings} ready={props.ready} beforeOpen={beforeOpen} />
      <UsageAmounts tokens={props.tokenUsage?.total.totalTokens} cost={metrics?.estimatedCostUsd}
        scope="current" translate={t} />
    </div>
  </div>;
}
