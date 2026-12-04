// Registry of illustrated cosmetics. art = {"illo": "<key>", "colors": [...]} in the cosmetics table.
import { CARDS } from './cards';
import { HD_CARDS2 } from './cards2';
import { HD_CARDS } from './cardsHd';
import { HD_COVERS } from './coversHd';
import { DECOS } from './decos';
import { DECOS2 } from './decos2';
import { DECOS3 } from './decos3';
import { DECOS4 } from './decos4';
import { HD_DECOS } from './decosHd';
import { EFFECTS } from './effects';
import { HD_EFFECTS } from './effectsHd';
import type { Illo } from './kit';
import { HD_PLATES2 } from './plates2';
import { HD_PLATES } from './platesHd';
import { PLATE_ANCHOR, SCENES } from './scenes';
import { WRAPS } from './wraps';

export type IlloSlot = 'deco' | 'cover' | 'plate' | 'effect' | 'card';

const ALL_DECOS: Record<string, Illo> = { ...WRAPS, ...DECOS, ...DECOS4, ...DECOS3, ...DECOS2, ...HD_DECOS };
const ALL_CARDS: Record<string, Illo> = { ...CARDS, ...HD_CARDS, ...HD_CARDS2 };
const ALL_EFFECTS: Record<string, Illo> = { ...EFFECTS, ...HD_EFFECTS };

export function illoFor(slot: IlloSlot, key: string): Illo | null {
  if (slot === 'deco') return ALL_DECOS[key] ?? null;
  if (slot === 'effect') return ALL_EFFECTS[key] ?? null;
  if (slot === 'card') return ALL_CARDS[key] ?? null;
  // Purpose-built nameplates and covers first, then the shared scenes.
  const plate = HD_PLATES[key] ?? HD_PLATES2[key];
  if (slot === 'plate' && plate) return plate;
  if (slot === 'cover' && HD_COVERS[key]) return HD_COVERS[key];
  const s = SCENES[key];
  if (!s) return null;
  return slot === 'plate' ? { ...s, anchor: PLATE_ANCHOR[key] ?? 'mid' } : s;
}

export const ILLO_KEYS = {
  deco: Object.keys(ALL_DECOS),
  scene: [...Object.keys(HD_COVERS), ...Object.keys(HD_PLATES), ...Object.keys(HD_PLATES2), ...Object.keys(SCENES)],
  effect: Object.keys(ALL_EFFECTS),
  card: Object.keys(ALL_CARDS),
};
/** Deco view box: the avatar circle is 70 of its 120 units, so the canvas is 120/70 of the avatar size. */
export const DECO_SCALE = 120 / 70;
export { CARD_EDGE, CARD_VB } from './cards';
