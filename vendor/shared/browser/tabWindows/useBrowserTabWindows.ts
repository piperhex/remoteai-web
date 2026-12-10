import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { moveNativeBrowserTab } from '../managed/providerBrowserSession';
import { isDesktopApp } from '../../platform/localBackend';
import { message } from 'antd';
import { useTabWindowState, group, MAIN, type Browser } from './useTabWindowState';
import type { TabHit, TabDrop } from './geometry';
import { findWindowDrop } from './geometry';
import { openBrowserPopup, type BrowserPopup } from './popup';
import { positionBrowserPopup } from './placement';
import { floatingPointer } from './floatingPointer';
import { floatTab } from './floatTab';
import { useTabWindowOrigins } from './useTabWindowOrigins';
import { carryBrowserFrame } from './frameTransfer';
import { remainingBrowserTabs } from '../../provider-market/browserTabCommands';
import { openBrowserDataTab, openExtensionOptionsTab, type BrowserDataPageKind, type BrowserTab }
  from '../../provider-market/browserState';
import type { ExtensionOptionsPage } from '../extensions/optionsPage';
import type { MarketText } from '../../provider-market/i18n';
import type { BrowserClient } from '../automation';

/** The application owns tabs and their resources. Windows only own placement and selection. */
export function useBrowserTabWindows(browser: Browser, root: () => HTMLElement | null, t: MarketText) {
  const { state, setState, latest, alive, floating } = useTabWindowState(browser, root);
  const { origins, pending } = useTabWindowOrigins(state.popups);
  const busy = useRef(new Set<string>());

  const windowTargets = () => {
    const { state: current, root: mainRoot } = latest.current;
    return [...current.popups.map(popup => ({ id: popup.id, container: popup.container })),
      { id: MAIN, container: mainRoot() }];
  };
  const destination = (drop: TabHit, positions = origins.current) => {
    const source = latest.current.state.owners[drop.id] ?? MAIN;
    return findWindowDrop(windowTargets().filter(entry => entry.id !== source), source, drop, positions);
  };
  const moveTab = async (id: string, target: string, opened?: BrowserPopup) => {
    const { browser: model, state: current } = latest.current;
    const source = current.owners[id] ?? MAIN;
    if (!alive.current || !model.tabs.some(tab => tab.id === id)) return false;
    if (source === target) return true;
    const viewFor = (key: string) => key ? current.popups.find(popup => popup.id === key)?.view : window;
    const targetView = opened?.view ?? viewFor(target);
    if (!targetView || targetView.closed) return false;
    if (isDesktopApp) await moveNativeBrowserTab(id, target || null);
    if (!alive.current || !latest.current.browser.tabs.some(tab => tab.id === id)) return false;
    const from = viewFor(source);
    if (!isDesktopApp && from && !from.closed) carryBrowserFrame(id, from.document, targetView.document);
    flushSync(() => {
      setState(value => {
        const next = remainingBrowserTabs(group(value, latest.current.browser.tabs, source), id, [id]);
        return { owners: { ...value.owners, [id]: target },
          selected: { ...value.selected, [source]: next.activeId, [target]: id },
          popups: opened ? [...value.popups, opened] : value.popups };
      });
      model.onSelect(id);
    });
    return true;
  };
  const fillEmptyMain = () => {
    const { state: value, browser: model } = latest.current;
    if (alive.current && !group(value, model.tabs, MAIN).length) model.onNewTab();
  };
  const failed = (error: unknown) => {
    console.error('Browser tab transfer failed', error);
    if (alive.current) void message.error({ content: t('market.browserFailed'),
      style: { maxWidth: 400, marginInline: 'auto' } });
  };
  const startFloat = (drop: TabDrop, event: PointerEvent) => {
    if (floating.current || busy.current.has(drop.id)) return false;
    const { state: value, browser: model } = latest.current;
    const source = value.popups.find(popup => popup.id === value.owners[drop.id]);
    const pointer = floatingPointer(drop, event, [window, ...value.popups.map(popup => popup.view)]);
    floating.current = pointer;
    busy.current.add(drop.id);
    void floatTab(pointer, { title: t('market.browserNavigation'), source, windows: windowTargets(),
      reuse: !!source && group(value, model.tabs, source.id).length === 1, origins: pending.current,
      moveTab: (target, opened) => moveTab(drop.id, target, opened),
      reorder: (target, after) => model.onReorderTab(drop.id, target, after),
    }).catch(failed).finally(() => {
      pointer.cancel(); floating.current = undefined; busy.current.delete(drop.id); fillEmptyMain();
    });
    return true;
  };
  const transfer = async (drop: TabDrop) => {
    const { state: current, browser: model } = latest.current;
    const source = current.owners[drop.id] ?? MAIN;
    if (busy.current.has(drop.id)) return;
    let opened: BrowserPopup | undefined;
    busy.current.add(drop.id);
    try {
      const hit = destination(drop, pending.current ? await pending.current : undefined);
      const sourceWindow = current.popups.find(popup => popup.id === source);
      if (!hit && sourceWindow && group(current, model.tabs, source).length === 1) {
        await positionBrowserPopup(sourceWindow, drop, sourceWindow);
        return;
      }
      if (!hit) opened = await openBrowserPopup(drop, t('market.browserNavigation'), sourceWindow);
      const target = hit?.id ?? opened!.id;
      if (!await moveTab(drop.id, target, opened)) { opened?.dispose(); return; }
      const targetView = opened?.view ?? current.popups.find(popup => popup.id === target)?.view ?? window;
      fillEmptyMain();
      if (hit?.insertion) model.onReorderTab(drop.id, hit.insertion.id, hit.insertion.after);
      targetView.focus();
    } catch (error) {
      opened?.dispose();
      failed(error);
    } finally { busy.current.delete(drop.id); }
  };

  const forWindow = (id = MAIN) => {
    const tabs = group(state, browser.tabs, id);
    const activeId = [browser.activeId, state.selected[id]].find(key => tabs.some(tab => tab.id === key))
      ?? tabs[0]?.id ?? '';
    const select = (tab: string) => {
      setState(value => ({ ...value, selected: { ...value.selected, [id]: tab } }));
      browser.onSelect(tab);
    };
    const claim = (tab?: string) => {
      if (tab) setState(value => ({ ...value, owners: { ...value.owners, [tab]: id },
        selected: { ...value.selected, [id]: tab } }));
    };
    const close = (ids: string[]) => {
      const next = remainingBrowserTabs(tabs, activeId, ids);
      browser.onCloseTabs(ids);
      if (next.activeId && ids.includes(activeId)) select(next.activeId);
      if (!id && !next.tabs.length) browser.onNewTab();
    };
    const show = (next: { tabs: BrowserTab[]; activeId: string }) => {
      const tab = next.tabs.find(entry => entry.id === next.activeId);
      if (tab) { browser.showTab(tab); claim(tab.id); }
    };
    return { ...browser, tabs, activeId, onSelect: select, onCloseTab: (tab: string) => close([tab]),
      onExitIncognito: (tab: string) => { if (tab === activeId) claim(browser.onExitIncognito(tab, tabs)); },
      onCloseTabs: close, onDropTabOutside: transfer, onFloatTab: startFloat, findTabDrop: destination,
      onNewTab: (incognito = false) => claim(browser.onNewTab(incognito)),
      onOpenDataPage: (kind: BrowserDataPageKind, opener: string, client?: BrowserClient) =>
        show(openBrowserDataTab(tabs, kind, opener, client)),
      onOpenExtensionOptions: (page: ExtensionOptionsPage, url: string) => show(openExtensionOptionsTab(tabs, page, url)),
      onPopup: (tab: string, url: string, popupId?: string) => claim(browser.onPopup(tab, url, popupId)) };
  };
  return { popups: state.popups, forWindow };
}
