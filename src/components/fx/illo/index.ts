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
import { HD_WRAPS } from './wrapsHd';
import { BUNDLE_COVERS, BUNDLE_DECOS, BUNDLE_EFFECTS, BUNDLE_PLATES } from './bundles';
import type { Illo } from './kit';
import { HD_PLATES2 } from './plates2';
import { HD_PLATES3 } from './plates3';
import { HD_PLATES } from './platesHd';
import { NAMECARDS } from './namecards';
import { OVERLAYS } from './overlays';
import { COVER_OVERLAYS } from './coverOverlays';

export type IlloSlot = 'deco' | 'cover' | 'plate' | 'effect' | 'card';

const ALL_DECOS: Record<string, Illo> = { ...BUNDLE_DECOS, ...DECOS5, ...DECOS4, ...DECOS3, ...DECOS2, ...HD_DECOS };
const ALL_CARDS: Record<string, Illo> = { ...HD_CARDS, ...HD_CARDS2 };
const ALL_EFFECTS: Record<string, Illo> = { ...BUNDLE_EFFECTS, ...HD_EFFECTS };

export function illoFor(slot: IlloSlot, key: string): Illo | null {
  if (slot === 'deco') return ALL_DECOS[key] ?? null;
  if (slot === 'effect') return ALL_EFFECTS[key] ?? null;
  if (slot === 'card') return ALL_CARDS[key] ?? HD_WRAPS[key]?.top ?? null;
  if (slot === 'plate') return NAMECARDS[key] ?? OVERLAYS[key] ?? BUNDLE_PLATES[key] ?? HD_PLATES[key] ?? HD_PLATES2[key] ?? HD_PLATES3[key] ?? null;
  return COVER_OVERLAYS[key] ?? BUNDLE_COVERS[key] ?? HD_COVERS[key] ?? null;
}

export const ILLO_KEYS = {
  deco: Object.keys(ALL_DECOS),
  scene: [...Object.keys(NAMECARDS), ...Object.keys(BUNDLE_COVERS), ...Object.keys(BUNDLE_PLATES), ...Object.keys(HD_COVERS), ...Object.keys(HD_PLATES), ...Object.keys(HD_PLATES2), ...Object.keys(HD_PLATES3)],
  effect: Object.keys(ALL_EFFECTS),
  card: [...Object.keys(ALL_CARDS), ...Object.keys(HD_WRAPS)],
};
/** Deco view box: the avatar circle is 70 of its 120 units, so the canvas is 120/70 of the avatar size. */
/**
 * Whole-card profile frames (Discord-style "profile frame"): a top piece (CARD_VB, card top edge at y 70), a bottom
 * piece (WRAP_BOTTOM_VB, card bottom edge at y WRAP_BOTTOM_EDGE) and an optional side rail tile (WRAP_SIDE_VB) repeated
 * down both card edges between them. Nothing is stretched, so the frame fits a card of any height.
 */
export interface WrapFrame {
  top: Illo;
  bottom: Illo;
  side?: Illo;
}
export const WRAP_FRAMES: Record<string, WrapFrame> = { ...HD_WRAPS };
export const wrapFor = (key: string): WrapFrame | null => WRAP_FRAMES[key] ?? null;
export { WRAP_BOTTOM_EDGE, WRAP_BOTTOM_VB, WRAP_SIDE_VB } from './cards';

export const DECO_SCALE = 120 / 70;
export { CARD_EDGE, CARD_VB } from './cards';
