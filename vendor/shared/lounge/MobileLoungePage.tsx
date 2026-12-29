import { accountName } from './names';
import { useRef, useSyncExternalStore } from 'react';
import { ArrowDown, Ban, ChevronLeft, CircleUserRound, Info, MessagesSquare } from 'lucide-react';
import { displayText as t } from '../localization/messages';
import { getInterfaceLanguage, subscribeInterfaceLanguage } from '../localization/interfaceLanguage';
import type { LoungeController } from './controller';
import { useMobileLounge, type MobileLounge } from './useMobileLounge';
import { contactStatus } from './contacts';
import { LoungeComposer } from './LoungeComposer';
import type { LoungeComposerHandle } from './mention';
import { LoungeHistory, LoungeHistoryWarning } from './LoungeHistory';
import { LoungeGallery } from './LoungePreview';
import { LoungeAvatarSettings } from './LoungeAvatarSettings';
import { LoungeAvatar } from './LoungeAvatar';
import { LoungeClientVersion } from './LoungeClientVersion';
import { hasOnlineClientDevices } from './clientPresence';
import { LoungeModeration } from './LoungeModeration';
import { LoungeBlockDialog } from './LoungeBlockDialog';
import { LoungeAbout } from './MobileLoungeSheet';
import { MobileLoungeChats, MobileLoungeMembers } from './MobileLoungeChats';
import { MobileLoungeThread } from './MobileLoungeThread';
import { MobileLoungeProfile, LoungeDeleteDialog } from './MobileLoungeProfile';
import { MobileLoungeNewChat } from './LoungeNewChat';
import './mobile.css';

export function MobileLoungePage({ controller, onBack, active = true }: {
  controller: LoungeController; onBack?: () => void; active?: boolean;
}) {
  useSyncExternalStore(subscribeInterfaceLanguage, getInterfaceLanguage);
  const model = useMobileLounge(controller, active);
  const composer = useRef<LoungeComposerHandle>(null);
  const { state, contact } = model;
  return <section className="lounge-page lounge-mobile" style={active ? undefined : { display: 'none' }}>
    {model.chats ? <MobileLoungeChats model={model} controller={controller} onBack={onBack} /> : <>
      <MobileHeading model={model} />
      <div className="lounge-mobile-thread">
        <MobileLoungeThread key={`thread:${state.conversation}`} model={model} controller={controller}
          mention={user => composer.current?.mention(user)} />
        {(model.showLatest || model.navigation.focus) && <button className="lounge-jump" type="button"
          aria-label={t('client.lounge.latest')} onClick={model.latest}><ArrowDown size={20} aria-hidden /></button>}
      </div>
      {model.muted && <p className="lounge-mute-notice" role="status">{t('client.lounge.mutedUntil', {
        time: new Date(state.policy.mutedUntil!).toLocaleString(),
      })}</p>}
      {!!state.conversation && state.status === 'connected' && !state.directAvailable
        && <p className="lounge-mute-notice">{t('client.lounge.directUpgrade')}</p>}
      {state.historyError && <LoungeHistoryWarning controller={controller} retrying={state.historyRetrying} />}
      {model.navigation.error && <p className="lounge-mute-notice" role="status">{t(model.navigation.error)}</p>}
      <LoungeComposer direct={!!state.conversation} filesAvailable={state.attachmentsAvailable}
        key={`composer:${state.conversation}`} mobile draftState={model.draftState} composerRef={composer}
        onOverlayChange={model.setComposerOverlay}
        reply={model.draftState.draft.reply} cancelReply={model.cancelReply}
        connected={state.status === 'connected' && !model.muted && (!state.conversation || state.directAvailable)}
        send={draft => controller.send({ ...draft, to: state.conversation || undefined })}
        onHistory={() => model.setHistory(true)} extraActions={close => <>
          <button type="button" className="lounge-about-trigger" onClick={() => { close(); model.setSheet('about'); }}>
            <Info size={24} />{t('client.lounge.about')}</button>
          <button type="button" onClick={() => { close(); model.setAvatar(true); }}>
            <CircleUserRound size={24} />{t('client.lounge.avatarSettings')}</button>
          {contact && state.directAvailable && <button type="button" onClick={() => {
            close(); model.setBlocking(contact.user);
          }}><Ban size={24} />{t(state.blocked.includes(contact.user.id)
              ? 'client.lounge.unblockUser' : 'client.lounge.blockUser')}</button>}
        </>} />
    </>}
    {model.sheet === 'members' && <MobileLoungeMembers model={model} />}
    {model.sheet === 'new-chat' && <MobileLoungeNewChat controller={controller} state={state}
      select={model.select} close={() => model.setSheet(undefined)} />}
    {model.sheet === 'about' && <LoungeAbout direct={!!contact} close={() => model.setSheet(undefined)} />}
    <LoungeHistory mobile open={model.history} active={active} controller={controller}
      close={() => model.setHistory(false)}
      mention={user => { model.setHistory(false); composer.current?.mention(user); }}
      preview={model.setPreview} reply={model.quote} direct={model.select} profile={model.setProfile}
      locate={model.locate} navigationError={model.navigation.error} />
    {model.avatar && state.user && <LoungeAvatarSettings user={state.user} controller={controller}
      close={() => model.setAvatar(false)} />}
    {model.moderating && <LoungeModeration user={model.moderating} controller={controller}
      close={() => model.setModerating(undefined)} />}
    {model.blocking && <LoungeBlockDialog user={model.blocking} blocked={state.blocked.includes(model.blocking.id)}
      controller={controller} close={() => model.setBlocking(undefined)} />}
    {model.preview && <LoungeGallery controller={controller} initial={model.preview}
      close={() => model.setPreview(undefined)} />}
    <MobileLoungeProfile model={model} controller={controller} />
    <LoungeDeleteDialog model={model} />
  </section>;
}

function MobileHeading({ model }: { model: MobileLounge }) {
  const { state, contact } = model;
  const devicePresence = hasOnlineClientDevices(contact, state.status);
  const status = state.status !== 'connected' ? t(`client.lounge.${state.status}`)
    : contact ? t(contactStatus(contact)) : state.onlineCount !== undefined
      ? t('client.lounge.mobileOnlineCount', { count: state.onlineCount }) : t('client.lounge.membersShort');
  return <header className="lounge-mobile-heading lounge-heading">
    <button type="button" aria-label={t('client.lounge.backToChats')}
      onClick={() => model.setChats(true)}><ChevronLeft size={22} /></button>
    <div className={`lounge-heading-identity${contact ? ' is-private' : ''}`}>
      {contact && <LoungeAvatar user={contact.user} onProfile={() => model.setProfile(contact.user)} />}
      <div className="lounge-heading-details">
        <h1>{contact ? <button type="button" className="lounge-heading-account"
          aria-label={t('client.lounge.viewProfile', { account: accountName(contact.user) })}
          aria-description={devicePresence ? t('client.lounge.userOnline') : undefined}
          onClick={() => model.setProfile(contact.user)}>
          <span className="lounge-heading-account-name">{accountName(contact.user)}</span>
          <LoungeClientVersion user={contact.user} online={devicePresence} /></button>
          : t('client.lounge.title')}</h1>
        {!devicePresence && <button type="button" className="lounge-members-trigger"
          onClick={() => model.setSheet('members')}>
          <i className={state.status === 'connected' && (!contact || contact.online === true) ? 'is-online' : ''} />
          <span className={contact ? 'lounge-peer-status' : state.onlineCount !== undefined
            ? 'lounge-online-count' : undefined}>{status}</span></button>}
      </div>
    </div>
    <button type="button" className="lounge-chats-trigger" aria-label={t('client.lounge.chats')}
      onClick={() => model.setChats(true)}>
      <MessagesSquare size={17} />{t('client.lounge.chats')}
      {state.unread > 0 && <span className="lounge-chat-badge">{state.unread > 99 ? '99+' : state.unread}</span>}
    </button>
  </header>;
}
