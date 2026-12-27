import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ConfigProvider, theme } from 'antd';
import { GripHorizontal, Sparkles, X } from 'lucide-react';
import { guiFontStyle, useGuiFontSize } from '../../appearance/fontSize';
import { useDesktopLayout } from '../../layout/useDesktopLayout';
import { t, useLanguage } from '../../localization/browserClient';
import { useChatSurfaceTheme } from '../../remote-chat/views/useChatSurfaceTheme';
import { useAgentWindow, type AgentView } from './agentContext';
import { useWindowFrame } from './useWindowFrame';
import styles from './AgentWindow.module.less';

interface Props {
  host: string;
  children(view: AgentView): ReactNode;
}

/** Keep the portal host stable even while a presentation editor enters the browser's top layer. */
function useEditorLayer(visible: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const layer = ref.current;
    if (!visible || !layer || !layer.showPopover) return;
    const update = () => {
      const fullscreen = document.querySelector('.presentation-page[data-fullscreen="true"][popover]');
      if (fullscreen && !layer.hasAttribute('popover')) {
        layer.setAttribute('popover', 'manual');
        layer.showPopover();
      } else if (!fullscreen && layer.hasAttribute('popover')) {
        layer.hidePopover();
        layer.removeAttribute('popover');
      }
    };
    update();
    document.addEventListener('toggle', update, true);
    return () => {
      document.removeEventListener('toggle', update, true);
      if (layer.hasAttribute('popover')) { layer.hidePopover(); layer.removeAttribute('popover'); }
    };
  }, [visible]);
  return ref;
}

export function AgentWindow({ host, children }: Props) {
  useLanguage();
  const { token } = theme.useToken();
  const { target, open, floating, show, hide, last, visible, report } = useAgentWindow(host);
  const desktop = useDesktopLayout();
  const palette = useChatSurfaceTheme();
  const frame = useWindowFrame(!!open, target);
  const fontSize = useGuiFontSize();
  const ref = useEditorLayer(!!target);
  if (!target && !last) return null;
  const title = t('client.discovery.assistant');
  const resize = t('client.discovery.resizeChat');
  const border = 'var(--app-border, ' + token.colorBorderSecondary + ')';
  const muted = 'var(--app-muted, ' + token.colorTextSecondary + ')';
  const accent = 'var(--app-accent, ' + token.colorPrimary + ')';
  // Phone Web exposes the native chat colors on the document root. Inherit them through the portal.
  const surface = desktop ? token.colorBgElevated : 'var(--app-surface, ' + token.colorBgElevated + ')';
  return createPortal(<div ref={ref} className={styles.layer} hidden={!target}
    style={{ ...(desktop && palette), fontFamily: token.fontFamily, fontSize: token.fontSize,
      color: 'var(--app-ink, ' + token.colorText + ')' }}>
    {floating && target && <button type="button" className={styles.launcher} onClick={show}
      data-editor={target.id && target.module}
      aria-haspopup="dialog" style={{ background: token.colorPrimary, color: token.colorTextLightSolid }}>
      <Sparkles size={18} aria-hidden />{title}
    </button>}
    <section className={styles.panel} role="dialog" aria-modal="false" aria-label={title} hidden={!open}
      style={{ ...frame.style, background: surface, borderColor: border, boxShadow: token.boxShadowSecondary }}>
      <header className={styles.header} style={{ borderBottomColor: border }}>
        <button type="button" className={styles.move} aria-label={t('client.discovery.moveChat')}
          {...frame.bind('move')}>
          <Sparkles size={17} color={accent} aria-hidden />
          <strong>{title}</strong>
          <span title={target?.name} style={{ color: muted }}>{target?.name}</span>
          <GripHorizontal size={17} color={token.colorTextTertiary} aria-hidden />
        </button>
        <button className={styles.close} type="button" aria-label={t('client.mindMap.close')} onClick={hide}>
          <X size={18} aria-hidden />
        </button>
      </header>
      {open && target && !target.id && <div className={styles.empty}>
        <p style={{ color: muted }}>{target.select}</p>
        <button type="button" style={{ color: accent }} disabled={!target.canCreate}
          onClick={target.create}>{target.createLabel}</button>
      </div>}
      {last && report && <div className={'chat-page ' + styles.content} hidden={!visible}
        style={guiFontStyle(fontSize)} key={last.session.key}>
        <ConfigProvider getPopupContainer={() => ref.current ?? document.body}>
          {children({ ...last, active: visible, report })}
        </ConfigProvider>
      </div>}
      <button type="button" aria-label={resize} className={styles.nw} {...frame.bind('nw')} />
      <button type="button" aria-label={resize} className={styles.se} {...frame.bind('se')} />
    </section>
  </div>, document.body);
}
