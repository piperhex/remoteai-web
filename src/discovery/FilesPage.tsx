import { lazy, Suspense, useEffect } from 'react';
import { useViewActive } from '../../../../shared/RetainedView';
import { Check, ChevronDown, ChevronLeft, Ellipsis, Eye, File, FileText, Film, FolderClosed, HardDrive,
  House, Image, Monitor, RotateCw, Search, SlidersHorizontal } from 'lucide-react';
import { displayError, displayText, getLocale, t, useLanguage } from '../../../../shared/localization/browserClient';
import { ChatDevices } from '../../../../shared/remote-chat/views/ChatDevices';
import { textKey, type ExplorerEntry } from '../../../../shared/project-explorer/model';
import { fileCaption, fileDetails, fileOptionGroups, mobileFileShortcuts, splitVolume, useMobileFiles }
  from '../../../../shared/project-explorer/useMobileFiles';
import type { DiscoveryFilesProps } from '../../../../shared/project-explorer/useMobileFileActions';
import { useTreeGesture } from '../../../../shared/project-browser/useTreeGesture';
import { FileEntryActions, useEntryActions } from './FileEntryActions';
import type { RemoteDevice } from '../types';
import './files.less';

const shortcutIcons = { home: House, desktop: Monitor, documents: FileText, pictures: Image, videos: Film };
const FilePresentation = lazy(() => import('./FilePresentation'));

function FileRow({ entry, root, showMenuButton, open, menu }: {
  entry: ExplorerEntry; root: boolean; showMenuButton: boolean; open: () => void; menu: () => void;
}) {
  const gesture = useTreeGesture(menu);
  const Icon = root ? HardDrive : entry.directory ? FolderClosed : File;
  return <div className="files-row">
    <button className="files-entry" {...gesture} onClick={open}>
      <Icon className={root ? 'drive' : entry.directory ? 'folder' : 'file'} size={30} />
      <span><strong>{entry.name}</strong>{!root && <small>{fileCaption(entry, getLocale(), t)}</small>}</span>
    </button>
    {showMenuButton && <button className="files-more" aria-haspopup="menu" onClick={menu}
      aria-label={t('client.desktopGuiErrors.message', { value1: t('client.projectBrowser.fileActions'),
        value2: entry.name })}><Ellipsis size={18} /></button>}
  </div>;
}

export function FilesPage(props: DiscoveryFilesProps<RemoteDevice>) {
  useLanguage();
  const active = useViewActive();
  const browser = useMobileFiles(props);
  const actions = useEntryActions(browser, props);
  const locale = getLocale();
  const title = t('client.projectBrowser.browseFiles');
  const computer = t('client.settings.chooseAComputer');
  const backLabel = browser.file || browser.panel || browser.searching ? t(textKey('back'))
    : browser.directory ? t(textKey('up')) : t('client.discovery.back');
  const [volume, tail] = splitVolume(browser.directory);
  useEffect(() => {
    if (!active || actions.presentation) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || browser.panel === 'devices') return;
      event.preventDefault();
      if (actions.prompt) actions.cancel();
      else if (actions.entry) actions.close();
      else browser.back();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [active, browser.back, browser.panel, actions]);
  const selected = browser.file ?? (browser.directory ? { name: browser.directory,
    path: browser.directory, directory: true } : undefined);
  return <section className="mobile-files" hidden={!active} aria-label={title}>
    <header>
      <button className="files-computer" aria-label={computer} onClick={() => browser.setPanel('devices')}>
        <Monitor size={17} /><span>{props.device?.name || computer}</span><ChevronDown size={14} />
      </button>
      {browser.file && <h1>{t(textKey('details'))}</h1>}
      <div className="files-tools">
        {browser.file && actions.canPreview(browser.file) && <button aria-label={t(actions.previewLabel(browser.file))}
          onClick={() => actions.preview(browser.file!)}><Eye size={20} /></button>}
        {!browser.file && <>
        <button aria-label={t(textKey('search'))} onClick={browser.toggleSearch}>
          <Search size={21} /></button>
        <button aria-label={t(textKey('sort'))}
          aria-expanded={browser.panel === 'options'} onClick={() => browser.setPanel('options')}>
          <SlidersHorizontal size={20} /></button>
      </>}</div>
    </header>
    <div className="files-shortcuts">
      {mobileFileShortcuts.map(({ key, label }) => {
        const Icon = shortcutIcons[key];
        return <button key={key} type="button" aria-label={t(label)} disabled={!props.ready || !browser.shortcuts?.[key]}
          onClick={() => browser.openShortcut(key)}><Icon size={21} aria-hidden="true" /></button>;
      })}
    </div>
    <div className="files-location">
      <button aria-label={backLabel} onClick={browser.back}><ChevronLeft size={21} /></button>
      <span className="files-path" aria-label={browser.directory || t(textKey('computer'))} title={browser.directory}>
        {volume}<span dir="rtl"><bdi dir="ltr">{tail || (!volume && t(textKey('computer')))}</bdi></span>
      </span>
      {!browser.file && <button disabled={!props.ready} aria-label={t(textKey('refresh'))} onClick={browser.refresh}>
        <RotateCw size={17} /></button>}
      {selected && <button disabled={!props.ready} aria-haspopup="menu" aria-label={t('client.projectBrowser.fileActions')}
        onClick={() => actions.showEntry(selected)}><Ellipsis size={18} /></button>}
    </div>
    {browser.file ? <dl className="files-details">{fileDetails(browser.file, locale, t).map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : <>
      {browser.searching && <input className="files-search" type="search" autoFocus value={browser.query}
        aria-label={t(textKey('search'))} placeholder={t(textKey('search'))}
        onChange={e => browser.setQuery(e.target.value)} />}
      <div key={browser.directory} className="files-scroll">
        {browser.status && <p className="files-status" role="status">{t(browser.status)}</p>}
        {props.ready && <div className={'files-entries ' + browser.layout}>{browser.entries.map(entry =>
          <FileRow key={entry.path} entry={entry} root={!browser.directory} showMenuButton={browser.layout === 'list'}
            open={() => browser.open(entry)} menu={() => actions.showEntry(entry)} />)}</div>}
        {browser.truncated && <p className="files-status">{t(textKey('truncated'))}</p>}
      </div>
    </>}
    {!actions.entry && !actions.prompt && (actions.error || actions.message) && <p role="status" className="files-feedback">
      {actions.error ? displayError(actions.error) : displayText(actions.message)}</p>}
    {(actions.entry || actions.prompt) && <FileEntryActions key={actions.prompt?.action ?? 'menu'}
      actions={actions} ready={props.ready} />}
    {browser.panel === 'options' && <div className="files-overlay">
      <button aria-label={t(textKey('cancel'))} className="files-scrim" onClick={browser.closePanel} />
      <div className="files-options" role="dialog" aria-label={t(textKey('sort'))}>
        {fileOptionGroups.map(group => <div key={group[0]}>{group.map(option => {
          const checked = option === browser.layout || option === browser.sort || option === browser.order;
          return <button key={option} aria-pressed={checked} onClick={() => browser.chooseOption(option)}>
            {t(textKey(option))}{checked && <Check size={18} />}</button>;
        })}</div>)}
      </div>
    </div>}
    {active && browser.panel === 'devices' && <ChatDevices devices={props.devices} onClose={browser.closePanel}
      choose={id => { browser.closePanel(); props.chooseDevice(id); }} />}
    {actions.presentation && <Suspense fallback={<p className="files-feedback" role="status">
      {t('client.projectBrowser.loading')}</p>}>
      <FilePresentation active={active} connected={props.ready} host={actions.presentationHost}
        target={actions.presentation} onClose={actions.closePresentation} />
    </Suspense>}
  </section>;
}
