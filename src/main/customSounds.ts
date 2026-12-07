// User-chosen sound files that replace the bundled cues (Appearance settings).
//
// The chosen file is *copied* into `<userData>/sounds/<event>.<ext>`: storing
// the original's path would break as soon as the user moves or deletes it.
// The presence of that file is the override — there is no other record of it,
// so the folder is the single source of truth. Kept electron-free (the folder
// is a parameter) so it stays unit-testable; main.ts owns the dialog and IPC.
import fs from 'fs';
import path from 'path';

/** The cues a user can replace. The About easter egg is deliberately not one of them. */
export const CUSTOM_SOUND_EVENTS = ['connect', 'disconnect', 'refresh', 'success', 'error'] as const;
export type CustomSoundEvent = typeof CUSTOM_SOUND_EVENTS[number];

const MIME: Record<string, string> = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg' };
export const SOUND_EXTENSIONS = Object.keys(MIME).map(e => e.slice(1));

/** A cue is a second or two; anything bigger is almost certainly the wrong file. */
export const MAX_SOUND_BYTES = 5 * 1024 * 1024;

export function isCustomSoundEvent(v: unknown): v is CustomSoundEvent {
  return typeof v === 'string' && (CUSTOM_SOUND_EVENTS as readonly string[]).includes(v);
}

function existingFile(dir: string, event: CustomSoundEvent): string | null {
  for (const ext of Object.keys(MIME)) {
    const p = path.join(dir, event + ext);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Sent to the renderer as a data URL: the page is served from
 * http://localhost in dev, where a file:// URL would be blocked.
 */
function toDataUrl(file: string): string {
  const mime = MIME[path.extname(file).toLowerCase()];
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

/** Copies `source` in as the override for `event`, replacing any previous one. Returns its data URL. */
export function saveCustomSound(dir: string, event: CustomSoundEvent, source: string): string {
  const ext = path.extname(source).toLowerCase();
  if (!MIME[ext]) throw new Error(`Unsupported sound format "${ext || '(none)'}": use ${SOUND_EXTENSIONS.join(', ')}`);
  const size = fs.statSync(source).size;
  if (size > MAX_SOUND_BYTES) throw new Error(`Sound file too large (${(size / 1048576).toFixed(1)} MB, max 5 MB)`);
  fs.mkdirSync(dir, { recursive: true });
  removeCustomSound(dir, event); // an old .wav must not outlive a new .mp3
  const target = path.join(dir, event + ext);
  fs.copyFileSync(source, target);
  return toDataUrl(target);
}

export function removeCustomSound(dir: string, event: CustomSoundEvent) {
  for (const ext of Object.keys(MIME)) fs.rmSync(path.join(dir, event + ext), { force: true });
}

/** Every override present, as data URLs. A missing folder means none. */
export function listCustomSounds(dir: string): Partial<Record<CustomSoundEvent, string>> {
  const out: Partial<Record<CustomSoundEvent, string>> = {};
  for (const ev of CUSTOM_SOUND_EVENTS) {
    const file = existingFile(dir, ev);
    if (file) out[ev] = toDataUrl(file);
  }
  return out;
}
