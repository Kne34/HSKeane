import { useSyncExternalStore } from 'react';
import type { RunConfig } from '../lib/exam/model';
import type { SessionSource } from '../lib/draft';
import type { SessionMode } from '../lib/session';
import type { DrillScope } from '../types';

export type Tab = 'learn' | 'library' | 'progress';

export type Overlay =
  | { type: 'session'; mode: SessionMode; seed: number; source?: SessionSource; resume?: boolean }
  | { type: 'packs'; view: 'level' | 'theme' }
  | { type: 'theme'; id: string }
  | { type: 'pack'; id: string }
  | { type: 'lesson'; id: string }
  | { type: 'word'; id: string }
  | { type: 'write'; id: string; position?: number }
  | { type: 'exam'; mode: 'mock' | 'practice'; scope?: DrillScope }
  | { type: 'run'; config: RunConfig; seed: number }
  | { type: 'report'; id: string }
  | { type: 'review'; id: string; only: 'missed' | 'all' };

interface NavigationState {
  tab: Tab;
  overlays: Overlay[];
}

let current: NavigationState = { tab: 'learn', overlays: [] };
const listeners = new Set<() => void>();
let leaveGuard: { depth: number; ask: () => void } | null = null;

export function guardLeaving(ask: () => void): () => void {
  const guard = { depth: current.overlays.length, ask };
  leaveGuard = guard;
  return () => {
    if (leaveGuard === guard) leaveGuard = null;
  };
}

const publish = (next: NavigationState): void => {
  current = next;
  listeners.forEach((listener) => listener());
};

export function startNavigation(): () => void {
  window.history.replaceState(current, '');
  const onPop = (event: PopStateEvent): void => {
    const next = event.state as NavigationState | null;
    if (leaveGuard && (next?.overlays?.length ?? 0) < leaveGuard.depth) {
      window.history.pushState(current, '');
      leaveGuard.ask();
      return;
    }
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

export const releaseGuard = (): void => {
  leaveGuard = null;
};

export const goBack = (): void => window.history.back();

export const isBusy = (): boolean => current.overlays.length > 0;

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useNavigation = (): NavigationState => useSyncExternalStore(subscribe, () => current);
