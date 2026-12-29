import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { State } from '../core/model';
import { commit, getState } from '../store';
import { buzz } from '../native';

export type Tab = 'today' | 'spending' | 'plan' | 'lent';
export interface MenuItem { label: string; run: () => void; danger?: boolean }

interface UI {
  tab: Tab;
  settings: boolean;
  /** Covers everything, for the tour. */
  full: ComponentChildren | null;
  sheet: { body: ComponentChildren; label: string; key: number } | null;
  menu: { x: number; y: number; items: MenuItem[] } | null;
  toast: { text: string; undo?: () => void; key: number } | null;
}
let ui: UI = { tab: 'today', settings: false, full: null, sheet: null, menu: null, toast: null };
const subs = new Set<() => void>();
const set = (p: Partial<UI>) => {
  ui = { ...ui, ...p };
  subs.forEach((f) => f());
};
export function useUI() {
  const [, r] = useState(0);
  useEffect(() => {
    const f = () => r((n) => n + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return ui;
}

let key = 0;
export const go = (tab: Tab) => { if (ui.tab !== tab) { buzz('tick'); set({ tab, menu: null }); window.scrollTo(0, 0); } };
export const openSettings = (on: boolean) => { set({ settings: on, menu: null }); window.scrollTo(0, 0); };
export const openSheet = (label: string, body: ComponentChildren) => set({ sheet: { body, label, key: ++key }, menu: null, toast: null });
export const dropSheet = (k: number) => { if (ui.sheet?.key === k) set({ sheet: null }); };
export const openFree = (body: ComponentChildren) => set({ full: body });
export const closeFree = () => set({ full: null });
export const closeMenu = () => set({ menu: null });
export function openMenu(e: MouseEvent, items: MenuItem[]) {
  buzz('tick');
  let { clientX: x, clientY: y } = e;
  if (!x && !y) {
    // Opened from the keyboard: grow from the control itself.
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  }
  set({ menu: { x, y, items } });
}

let toastTimer = 0;
export function toast(text: string, undo?: () => void) {
  clearTimeout(toastTimer);
  const k = ++key;
  set({ toast: { text, undo, key: k } });
  toastTimer = window.setTimeout(() => ui.toast?.key === k && set({ toast: null }), undo ? 6000 : 3000);
}
export const closeToast = () => set({ toast: null });

/** Apply a change that can be taken back until something else changes. */
export function commitUndoable(next: State, text: string) {
  const before = getState();
  commit(next);
  toast(text, () => {
    if (getState() === next) commit(before);
    closeToast();
  });
}

/** The open sheet registers how to animate itself shut. */
let shut: (() => void) | null = null;
export const onShut = (f: (() => void) | null) => (shut = f);
export const closeSheet = () => shut?.();

/** Android back: menu, then sheet, then settings, then Today. False means leave the app. */
export function back(): boolean {
  if (ui.menu) closeMenu();
  else if (ui.full) closeFree();
  else if (ui.sheet) closeSheet();
  else if (ui.settings) openSettings(false);
  else if (ui.tab !== 'today' && getState().ready) go('today');
  else return false;
  return true;
}
