import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  isCustomSoundEvent, listCustomSounds, removeCustomSound, saveCustomSound, MAX_SOUND_BYTES,
} from '../customSounds';

let tmp: string;
let dir: string;

function source(name: string, bytes: Buffer | string = 'ID3fake') {
  const p = path.join(tmp, name);
  fs.writeFileSync(p, bytes);
  return p;
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'boxy-sounds-'));
  dir = path.join(tmp, 'userData', 'sounds');
});

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('custom sounds', () => {
  it('lists nothing when the folder does not exist', () => {
    expect(listCustomSounds(dir)).toEqual({});
  });

  it('copies the file in and returns it as a data URL', () => {
    const src = source('coin.mp3', 'abc');
    const url = saveCustomSound(dir, 'success', src);
    expect(url).toBe(`data:audio/mpeg;base64,${Buffer.from('abc').toString('base64')}`);
    expect(fs.existsSync(path.join(dir, 'success.mp3'))).toBe(true);
    // The copy is what counts: the original can go away.
    fs.rmSync(src);
    expect(listCustomSounds(dir)).toEqual({ success: url });
  });

  it('replaces an override of another format instead of keeping both', () => {
    saveCustomSound(dir, 'error', source('a.wav'));
    saveCustomSound(dir, 'error', source('b.OGG', 'x'));
    expect(fs.readdirSync(dir)).toEqual(['error.ogg']);
    expect(listCustomSounds(dir).error).toMatch(/^data:audio\/ogg;base64,/);
  });

  it('refuses an unsupported format and an oversized file', () => {
    expect(() => saveCustomSound(dir, 'connect', source('a.flac'))).toThrow(/Unsupported/);
    expect(() => saveCustomSound(dir, 'connect', source('noext'))).toThrow(/Unsupported/);
    expect(() => saveCustomSound(dir, 'connect', source('big.mp3', Buffer.alloc(MAX_SOUND_BYTES + 1)))).toThrow(/too large/);
    expect(listCustomSounds(dir)).toEqual({});
  });

  it('removes an override, and removing a missing one is fine', () => {
    saveCustomSound(dir, 'refresh', source('r.mp3'));
    removeCustomSound(dir, 'refresh');
    removeCustomSound(dir, 'disconnect');
    expect(listCustomSounds(dir)).toEqual({});
  });

  it('accepts only the replaceable events', () => {
    expect(isCustomSoundEvent('connect')).toBe(true);
    expect(isCustomSoundEvent('faaah')).toBe(false);
    expect(isCustomSoundEvent('../evil')).toBe(false);
    expect(isCustomSoundEvent(1)).toBe(false);
  });
});
