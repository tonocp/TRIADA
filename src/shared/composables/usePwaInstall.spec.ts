import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPwaInstall, type PwaInstall } from './usePwaInstall';

const active: PwaInstall[] = [];

function start() {
  const install = createPwaInstall(window);
  active.push(install);
  return install;
}

function makeInstallEvent(prompt = vi.fn().mockResolvedValue({ outcome: 'accepted' })) {
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
  window.dispatchEvent(event);
  return event;
}

function simulateSafari(standalone: boolean, maxTouchPoints: number) {
  Object.defineProperty(navigator, 'standalone', { configurable: true, value: standalone });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: maxTouchPoints });
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
    'Version/26.1 Mobile/15E148 Safari/604.1',
  );
}

function simulateIosSafari(standalone: boolean) {
  simulateSafari(standalone, 5);
}

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
});

afterEach(() => {
  for (const install of active.splice(0)) install.stop();
  Reflect.deleteProperty(navigator, 'standalone');
  Reflect.deleteProperty(navigator, 'maxTouchPoints');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PWA installation offer', () => {
  it('only prompts after a deliberate action and consumes the offer once', async () => {
    const install = start();
    expect(install.offer.value).toBeNull();
    await install.promptInstall();

    const event = makeInstallEvent();
    expect(event.defaultPrevented).toBe(true);
    expect(install.offer.value).toBe('native');
    expect(event.prompt).not.toHaveBeenCalled();

    await install.promptInstall();
    await install.promptInstall();
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(install.offer.value).toBeNull();
  });

  it('remembers dismissal through reloads in the same tab', () => {
    const initial = start();
    const event = makeInstallEvent();
    initial.dismiss();
    initial.stop();
    expect(event.prompt).not.toHaveBeenCalled();

    const reloaded = start();
    makeInstallEvent();
    expect(reloaded.offer.value).toBeNull();
  });

  it('clears the offer if the browser reports installation outside the banner', () => {
    const install = start();
    makeInstallEvent();
    expect(install.offer.value).toBe('native');
    window.dispatchEvent(new Event('appinstalled'));
    expect(install.offer.value).toBeNull();
  });

  it('offers manual instructions in iOS Safari and stays hidden inside the installed app', () => {
    simulateIosSafari(false);
    expect(start().offer.value).toBe('safari');
    simulateIosSafari(true);
    expect(start().offer.value).toBeNull();
  });

  it('does not show the home screen instructions in desktop Safari on macOS', () => {
    simulateSafari(false, 0);
    expect(start().offer.value).toBeNull();
  });

  it('does not make an offer in standalone display mode', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(display-mode: standalone)',
    }));
    const install = start();
    makeInstallEvent();
    expect(install.offer.value).toBeNull();
  });

  it('keeps the offer dismissible when session storage is blocked', () => {
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('Session storage denied', 'SecurityError');
    });
    simulateIosSafari(false);
    const install = start();
    expect(install.offer.value).toBe('safari');
    install.dismiss();
    expect(install.offer.value).toBeNull();
  });

  it('clears a stale native event if the browser rejects the prompt', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const install = start();
    const error = new DOMException('Installation unavailable', 'NotAllowedError');
    makeInstallEvent(vi.fn().mockRejectedValue(error));
    await expect(install.promptInstall()).resolves.toBeUndefined();
    expect(install.offer.value).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('install'), error);
  });
});
