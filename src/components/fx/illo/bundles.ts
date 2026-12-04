// Shop drop 1: three Discord-style bundles. Each bundle = avatar decoration, nameplate, whole-card profile frame
// (top + tiling side rail + bottom), full-card profile effect (300 x 560) and profile cover. All animated.
import type { Illo } from './kit';
import type { WrapFrame } from './index';
import { oniCover, oniDeco, oniEffect, oniFrameBottom, oniFrameSide, oniFrameTop, oniPlate } from './oniMatsuri';
import { sheepCover, sheepDeco, sheepEffect, sheepFrameBottom, sheepFrameSide, sheepFrameTop, sheepPlate } from './countingSheep';
import { jadeCover, jadeDeco, jadeEffect, jadeFrameBottom, jadeFrameSide, jadeFrameTop, jadePlate } from './jadeCrane';

export const BUNDLE_DECOS: Record<string, Illo> = { oni_mask: oniDeco(), nightcap_nap: sheepDeco(), perched_crane: jadeDeco() };
export const BUNDLE_PLATES: Record<string, Illo> = { shimenawa_oni: oniPlate(), over_the_fence: sheepPlate(), crane_lake: jadePlate() };
export const BUNDLE_WRAPS: Record<string, WrapFrame> = {
  festival_torii: { top: oniFrameTop(), side: oniFrameSide(), bottom: oniFrameBottom() },
  cloud_nine: { top: sheepFrameTop(), side: sheepFrameSide(), bottom: sheepFrameBottom() },
  bamboo_court: { top: jadeFrameTop(), side: jadeFrameSide(), bottom: jadeFrameBottom() },
};
export const BUNDLE_EFFECTS: Record<string, Illo> = { lantern_drift: oniEffect(), sheep_float: sheepEffect(), petal_drift: jadeEffect() };
export const BUNDLE_COVERS: Record<string, Illo> = { matsuri_night: oniCover(), counting_hills: sheepCover(), jade_mountains: jadeCover() };
