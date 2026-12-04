// Registry of illustrated cosmetics. art = {"illo": "<key>", "colors": [...]} in the cosmetics table.
import { HD_CARDS2 } from './cards2';
import { HD_CARDS } from './cardsHd';
import { HD_COVERS } from './coversHd';
import { DECOS2 } from './decos2';
import { DECOS3 } from './decos3';
import { DECOS4 } from './decos4';
import { DECOS5 } from './decos5';
import { HD_DECOS } from './decosHd';
import { HD_EFFECTS } from './effectsHd';
import type { Illo } from './kit';
import { HD_PLATES2 } from './plates2';
import { HD_PLATES } from './platesHd';

export type IlloSlot = 'deco' | 'cover' | 'plate' | 'effect' | 'card';

const ALL_DECOS: Record<string, Illo> = { ...DECOS5, ...DECOS4, ...DECOS3, ...DECOS2, ...HD_DECOS };
const ALL_CARDS: Record<string, Illo> = { ...HD_CARDS, ...HD_CARDS2 };
const ALL_EFFECTS: Record<string, Illo> = { ...HD_EFFECTS };

export function illoFor(slot: IlloSlot, key: string): Illo | null {
  if (slot === 'deco') return ALL_DECOS[key] ?? null;
  if (slot === 'effect') return ALL_EFFECTS[key] ?? null;
  if (slot === 'card') return ALL_CARDS[key] ?? null;
  if (slot === 'plate') return HD_PLATES[key] ?? HD_PLATES2[key] ?? null;
  return HD_COVERS[key] ?? null;
}

export const ILLO_KEYS = {
  deco: Object.keys(ALL_DECOS),
  scene: [...Object.keys(HD_COVERS), ...Object.keys(HD_PLATES), ...Object.keys(HD_PLATES2)],
  effect: Object.keys(ALL_EFFECTS),
  card: Object.keys(ALL_CARDS),
};
/** Deco view box: the avatar circle is 70 of its 120 units, so the canvas is 120/70 of the avatar size. */
export const DECO_SCALE = 120 / 70;
export { CARD_EDGE, CARD_VB } from './cards';
