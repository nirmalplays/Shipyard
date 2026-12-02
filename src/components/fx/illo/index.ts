// Registry of illustrated cosmetics. art = {"illo": "<key>", "colors": [...]} in the cosmetics table.
import { DECOS } from './decos';
import { EFFECTS } from './effects';
import type { Illo } from './kit';
import { PLATE_ANCHOR, SCENES } from './scenes';

export type IlloSlot = 'deco' | 'cover' | 'plate' | 'effect';

export function illoFor(slot: IlloSlot, key: string): Illo | null {
  if (slot === 'deco') return DECOS[key] ?? null;
  if (slot === 'effect') return EFFECTS[key] ?? null;
  const s = SCENES[key];
  if (!s) return null;
  return slot === 'plate' ? { ...s, anchor: PLATE_ANCHOR[key] ?? 'mid' } : s;
}

export const ILLO_KEYS = { deco: Object.keys(DECOS), scene: Object.keys(SCENES), effect: Object.keys(EFFECTS) };
/** Deco view box: the avatar circle is 70 of its 120 units, so the canvas is 120/70 of the avatar size. */
export const DECO_SCALE = 120 / 70;
