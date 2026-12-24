// PWA wiring: service-worker registration (production only), install prompt and update notice.
import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  canInstall: boolean;
  updateReady: boolean;
  install: () => Promise<void>;
  applyUpdate: () => void;
}

let deferred: BeforeInstallPromptEvent | null = null;
let waiting: ServiceWorker | null = null;

export const usePwa = create<PwaState>()((set) => ({
  canInstall: false,
  updateReady: false,
  install: async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    set({ canInstall: false });
  },
  applyUpdate: () => {
    if (!waiting) return window.location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    waiting.postMessage('SKIP_WAITING');
  },
}));

export function initPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // show our own "Install app" button instead of the browser mini-bar
    deferred = e as BeforeInstallPromptEvent;
    usePwa.setState({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    usePwa.setState({ canInstall: false });
  });

  // A service worker in dev would serve stale Vite modules, so register only in production builds.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((reg) => {
        const watch = (sw: ServiceWorker | null) => {
          sw?.addEventListener('statechange', () => {
            if (sw.state === 'installed' && navigator.serviceWorker.controller) {
              waiting = sw;
              usePwa.setState({ updateReady: true });
            }
          });
        };
        if (reg.waiting && navigator.serviceWorker.controller) {
          waiting = reg.waiting;
          usePwa.setState({ updateReady: true });
        }
        reg.addEventListener('updatefound', () => watch(reg.installing));
        setInterval(() => void reg.update(), 60 * 60 * 1000); // check for a new version hourly
      })
      .catch((err) => console.warn('Service worker registration failed', err));
  });
}
