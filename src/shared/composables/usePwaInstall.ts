import { computed, ref, shallowRef } from 'vue';

interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

const dismissalKey = 'triada-pwa-install-dismissed';

function wasDismissed(browser: Window): boolean {
  try {
    return browser.sessionStorage.getItem(dismissalKey) === '1';
  } catch {
    return false;
  }
}

export function createPwaInstall(browser: Window) {
  const { standalone, userAgent, maxTouchPoints } = browser.navigator as Navigator & {
    standalone?: boolean;
  };
  const runningAsApp =
    standalone === true || browser.matchMedia('(display-mode: standalone)').matches;
  const iosSafari =
    standalone === false && maxTouchPoints > 0 && /Version\/[\d.]+ .*Safari\//.test(userAgent);
  const pending = shallowRef<InstallPromptEvent>();
  const dismissed = ref(wasDismissed(browser));
  const listeners = new AbortController();

  const offer = computed<'native' | 'safari' | null>(() => {
    if (runningAsApp || dismissed.value) return null;
    if (pending.value) return 'native';
    return iosSafari ? 'safari' : null;
  });

  function dismiss(): void {
    dismissed.value = true;
    pending.value = undefined;
    try {
      browser.sessionStorage.setItem(dismissalKey, '1');
    } catch {}
  }

  async function promptInstall(): Promise<void> {
    const event = pending.value;
    if (!event) return;
    dismiss();
    try {
      await event.prompt();
    } catch (error) {
      console.warn('Could not open the TRIADA install prompt', error);
    }
  }

  browser.addEventListener(
    'beforeinstallprompt',
    (event) => {
      const prompt = event as InstallPromptEvent;
      if (runningAsApp || dismissed.value || typeof prompt.prompt !== 'function') return;
      event.preventDefault();
      pending.value = prompt;
    },
    { signal: listeners.signal },
  );
  browser.addEventListener('appinstalled', dismiss, { signal: listeners.signal });

  return { offer, promptInstall, dismiss, stop: () => listeners.abort() };
}

export type PwaInstall = ReturnType<typeof createPwaInstall>;
