// Connect / disconnect / refresh / success / error sound cues. The files live in `assets/audio/` and Vite
// bundles them as hashed assets, so they ship inside `dist/renderer` with no
// extra `build.files` entry. On by default; `localStorage['soundsEnabled']`
// = 'false' turns them off (Appearance settings).
//
// Any cue but the easter egg can be replaced by a file of the user's. Main
// copies it into userData/sounds (src/main/customSounds.ts) and answers with
// a data URL; App.tsx loads them once at startup (`sound:list`) and hands them
// to `setCustomSound`, so `playSound` stays synchronous. The files never enter
// the repo or the build.
import connectUrl from '../../../assets/audio/connect.mp3';
import disconnectUrl from '../../../assets/audio/disconnect.mp3';
import errorUrl from '../../../assets/audio/error.mp3';
import faaahUrl from '../../../assets/audio/faaah.mp3';
import refreshUrl from '../../../assets/audio/refresh.mp3';
import successUrl from '../../../assets/audio/success.mp3';

// `faaah` is the About-cube easter egg.
export type SoundName = 'connect' | 'disconnect' | 'error' | 'refresh' | 'success' | 'faaah';

/** The cues a user can replace — same list as CUSTOM_SOUND_EVENTS in src/main/customSounds.ts. */
export const CUSTOM_SOUND_EVENTS = ['connect', 'disconnect', 'refresh', 'success', 'error'] as const;
export type CustomSoundEvent = typeof CUSTOM_SOUND_EVENTS[number];
export type CustomSounds = Partial<Record<CustomSoundEvent, string>>;

const URLS: Record<SoundName, string> = {
  connect: connectUrl, disconnect: disconnectUrl, error: errorUrl, refresh: refreshUrl, success: successUrl, faaah: faaahUrl,
};
const KEY = 'soundsEnabled';

let custom: CustomSounds = {};

/** Replaces (url) or drops (null) the user's file for one cue. */
export function setCustomSound(event: CustomSoundEvent, url: string | null) {
  const next = { ...custom };
  if (url) next[event] = url; else delete next[event];
  custom = next;
}

export function setCustomSounds(all: CustomSounds) {
  custom = { ...all };
}

function urlOf(name: SoundName): string {
  return (name !== 'faaah' && custom[name]) || URLS[name];
}

function start(url: string) {
  try { void new Audio(url).play().catch(() => {}); } catch {}
}

// A dropped server fails every in-flight call at once; one cue is enough.
const MIN_GAP_MS = 1000;
const lastPlayed: Partial<Record<SoundName, number>> = {};

export function loadSoundsEnabled(): boolean {
  try { return localStorage.getItem(KEY) !== 'false'; } catch { return true; }
}

export function saveSoundsEnabled(on: boolean) {
  try { localStorage.setItem(KEY, String(on)); } catch {}
}

/** Fire-and-forget: a blocked or failed playback must never surface as an error. */
export function playSound(name: SoundName) {
  if (!loadSoundsEnabled()) return;
  const now = Date.now();
  if (now - (lastPlayed[name] ?? 0) < MIN_GAP_MS) return;
  lastPlayed[name] = now;
  start(urlOf(name));
}

/** The settings' Test button: plays even with sounds turned off, and ignores the repeat gap. */
export function previewSound(name: SoundName) {
  start(urlOf(name));
}
