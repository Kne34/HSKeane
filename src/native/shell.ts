import { App as NativeApp } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { isBusy } from '../state/navigation';
import type { ThemeChoice } from '../types';

interface PaperThemePlugin {
  setDark(options: { dark: boolean }): Promise<void>;
}

const PaperTheme = registerPlugin<PaperThemePlugin>('PaperTheme');
const PAPER = { light: '#FAF7F2', dark: '#191816' } as const;
const THEME_KEY = 'hskeane-theme';

const prefersDark = (): MediaQueryList => window.matchMedia('(prefers-color-scheme: dark)');

export const resolveTheme = (choice: ThemeChoice): 'light' | 'dark' =>
  choice === 'system' ? (prefersDark().matches ? 'dark' : 'light') : choice;

export function applyTheme(choice: ThemeChoice): () => void {
  const paint = (): void => {
    const theme = resolveTheme(choice);
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', PAPER[theme]);
    if (Capacitor.isPluginAvailable('PaperTheme')) PaperTheme.setDark({ dark: theme === 'dark' }).catch(() => undefined);
  };
  try {
    localStorage.setItem(THEME_KEY, choice);
  } catch {
    document.documentElement.dataset.theme = resolveTheme(choice);
  }
  paint();
  const query = prefersDark();
  query.addEventListener('change', paint);
  return () => query.removeEventListener('change', paint);
}

export function handleBackButton(): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const handle = NativeApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back();
    else void NativeApp.minimizeApp();
  });
  return () => void handle.then((listener) => listener.remove());
}

export async function registerOfflineShell(): Promise<void> {
  if (Capacitor.isNativePlatform() || !import.meta.env.PROD) return;
  const { registerSW } = await import('virtual:pwa-register');
  let updateReady = false;
  const activateUpdate = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      updateReady = true;
    },
  });
  document.addEventListener('visibilitychange', () => {
    if (updateReady && document.visibilityState === 'hidden' && !isBusy()) void activateUpdate(true);
  });
}

export function requestDurableStorage(): void {
  void navigator.storage?.persist?.().catch(() => false);
}
