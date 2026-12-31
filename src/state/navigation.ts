import { useSyncExternalStore } from 'react';
import type { SessionMode } from '../lib/session';

export type Tab = 'learn' | 'library' | 'progress';

export type Overlay =
  | { type: 'session'; mode: SessionMode; seed: number }
  | { type: 'word'; id: string }
  | { type: 'write'; id: string };

interface NavigationState {
  tab: Tab;
  overlays: Overlay[];
}

let current: NavigationState = { tab: 'learn', overlays: [] };
const listeners = new Set<() => void>();

const publish = (next: NavigationState): void => {
  current = next;
  listeners.forEach((listener) => listener());
};

export function startNavigation(): () => void {
  window.history.replaceState(current, '');
  const onPop = (event: PopStateEvent): void => {
    const next = event.state as NavigationState | null;
    publish(next?.tab ? next : { tab: 'learn', overlays: [] });
  };
  window.addEventListener('popstate', onPop);
  return () => window.removeEventListener('popstate', onPop);
}

export function openTab(tab: Tab): void {
  if (tab === current.tab) return;
  if (tab === 'learn') {
    window.history.back();
    return;
  }
  const next: NavigationState = { tab, overlays: [] };
  if (current.tab === 'learn') window.history.pushState(next, '');
  else window.history.replaceState(next, '');
  publish(next);
}

export function openOverlay(overlay: Overlay): void {
  const next: NavigationState = { ...current, overlays: [...current.overlays, overlay] };
  window.history.pushState(next, '');
  publish(next);
}

export function replaceOverlay(overlay: Overlay): void {
  const next: NavigationState = { ...current, overlays: [...current.overlays.slice(0, -1), overlay] };
  window.history.replaceState(next, '');
  publish(next);
}

export const goBack = (): void => window.history.back();

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useNavigation = (): NavigationState => useSyncExternalStore(subscribe, () => current);
