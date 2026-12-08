export const chatGptInstallers = {
  x64: 'https://persistent.oaistatic.com/codex-app-prod/ChatGPT-x64.msix',
  arm64: 'https://persistent.oaistatic.com/codex-app-prod/ChatGPT-arm64.msix',
} as const;

export type InstallerArch = keyof typeof chatGptInstallers;
type WindowsInstaller = InstallerArch | 'choose' | null;
interface BrowserPlatform {
  platform: string;
  userAgent: string;
  userAgentData?: {
    platform: string;
    getHighEntropyValues?: (keys: string[]) => Promise<{ architecture?: string; bitness?: string; wow64?: boolean }>;
  };
}

export async function windowsInstaller(browser: BrowserPlatform, buildArch?: string): Promise<WindowsInstaller> {
  const hints = browser.userAgentData;
  const platform = hints?.platform || browser.platform;
  const windows = platform ? /^Win/i.test(platform) : /Windows NT/i.test(browser.userAgent);
  if (!windows) return null;
  // Windows browsers can report x64 in the user agent even on ARM. Prefer OS architecture hints.
  const cpu = await hints?.getHighEntropyValues?.(['architecture', 'bitness', 'wow64']).catch(() => undefined);
  if (cpu?.architecture === 'arm' && cpu.bitness === '64') return 'arm64';
  if (cpu?.architecture === 'x86' && (cpu.bitness === '64' || cpu.wow64)) return 'x64';
  if (cpu?.bitness === '32' && cpu.wow64 === false) return null;
  if (buildArch === 'aarch64' || buildArch === 'arm64') return 'arm64';
  if (buildArch === 'x86_64' || buildArch === 'x64') return 'x64';
  if (/arm64|aarch64/i.test(browser.userAgent)) return 'arm64';
  return 'choose';
}
