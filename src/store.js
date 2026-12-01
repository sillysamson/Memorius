import { useSyncExternalStore } from 'react';
import { native } from './native';

const KEY = 'memors-data';
export const VERSION = '1.5';
export const TYPES = ['homework', 'exam', 'prepping'];

export const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1679616).toString(36);

// Theme system is gone: one design (corporate). Only light/dark, text size and contrast remain.
export const defaultPrefs = {
  freq: 'due', daysBefore: 1, time: '08:00:00',
  soundGeneral: '', soundDeadline: '', soundGeneralName: '', soundDeadlineName: '', soundRev: 0,
  folder: '', folderUri: '',
  lang: 0, contrast: false, fontPct: 100,
  dark: true, warmth: false, battery: false,
  cb: false, reduceMotion: false, haptics: true,
};

function load() {
  const s = { cards: [], opus: [], slots: [], prefs: { ...defaultPrefs } };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (Array.isArray(o.cards)) s.cards = o.cards;
    if (Array.isArray(o.opus)) s.opus = o.opus;
    if (Array.isArray(o.slots)) s.slots = o.slots;
    if (o.prefs) for (const k in defaultPrefs) if (o.prefs[k] !== undefined) s.prefs[k] = o.prefs[k];
  } catch (e) { /* unreadable: start clean */ }
  return s;
}

let state = load();
const subs = new Set();
let saveTimer = 0, syncTimer = 0, labelsFn = () => ({});

export const setLabels = (fn) => { labelsFn = fn; };
export const getState = () => state;
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full */ } }, 250);
}

// reminders live in Kotlin (alarm + boot receiver), so the data they need is pushed there
export function syncReminders() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    const p = state.prefs;
    native.syncReminders({
      cards: state.cards.map((c) => ({ subject: c.subject, due: c.due, type: c.type, done: c.done })),
      prefs: { freq: p.freq, daysBefore: p.daysBefore, time: p.time, soundGeneral: p.soundGeneral, soundDeadline: p.soundDeadline, soundRev: p.soundRev },
      labels: labelsFn(),
    });
  }, 400);
}

export function set(patch) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
  persist();
  if (patch.cards || patch.prefs) syncReminders();
}
export const setPrefs = (p) => set({ prefs: { ...state.prefs, ...p } });
export const setCards = (fn) => set({ cards: fn(state.cards) });
export const setOpus = (fn) => set({ opus: fn(state.opus) });
export const setSlots = (fn) => set({ slots: fn(state.slots) });

// ---------- helpers ----------
// "2025-11-20" or "2025-11-20 18:30"; a bare date means the end of that day
export function dueMillis(c) {
  if (!c.due) return null;
  const m = c.due.match(/^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/);
  if (!m) return null;
  if (m[4]) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime();
  return new Date(+m[1], +m[2] - 1, +m[3], 23, 59).getTime();
}

export const todayIdx = () => { const d = new Date().getDay(); return d === 0 ? 0 : d - 1; };

export function move(list, i, dir, ok) {
  let j = i + dir;
  while (j >= 0 && j < list.length && ok && !ok(list[i], list[j])) j += dir;
  if (j < 0 || j >= list.length) return list;
  const a = list.slice();
  [a[i], a[j]] = [a[j], a[i]];
  return a;
}
