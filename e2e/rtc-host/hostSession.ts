import { DesktopHostSession } from './session';

/** A synthetic remote computer for browser integration tests, never imported by production entry points. */
export class HostSession extends DesktopHostSession {
  override async open() {
    const offer = await super.open();
    return { ...offer, capabilities: { platform: offer.platform, displaySessions: offer.displaySessions === true,
      keyboard: true, control: true, inputFocus: true,
      clipboardNative: true, clipboardFiles: offer.platform === 'windows', clipboard: true, horizontalScroll: true,
      security: false, privacyScreen: false, resolution: false } };
  }
}
