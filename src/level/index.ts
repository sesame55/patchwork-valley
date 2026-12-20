import { oldSheetValley } from './oldSheetValley';
import { laundryLane } from './laundryLane';
import { patchShop } from './patchShop';
import { patchworkPlaza } from './patchworkPlaza';
import { returnFerry } from './returnFerry';
import { bellowsDyehouse } from './bellowsDyehouse';
import { invertedPost } from './invertedPost';
import { quiltReverse } from './quiltReverse';
import type { LevelData } from './types';

/** Chapter order: the level selector and “next level” follow it. */
export const LEVEL_ORDER: LevelData[] = [oldSheetValley, patchShop, laundryLane, patchworkPlaza, returnFerry, bellowsDyehouse, invertedPost, quiltReverse];

export const LEVELS: Record<string, LevelData> = Object.fromEntries(LEVEL_ORDER.map((l) => [l.id, l]));

/** `?level=patch-shop` opens the workshop; no parameter (or unknown id) opens 舊被單谷. */
export function levelFromUrl(search: string): LevelData {
  const id = new URLSearchParams(search).get('level');
  return (id && LEVELS[id]) || oldSheetValley;
}

export function nextLevel(level: LevelData): LevelData | undefined {
  return LEVEL_ORDER[LEVEL_ORDER.indexOf(level) + 1];
}

/** URL for a level, keeping other query flags such as ?closeup. */
export function levelUrl(level: LevelData, search: string): string {
  const q = new URLSearchParams(search);
  if (level === oldSheetValley) q.delete('level');
  else q.set('level', level.id);
  const s = q.toString();
  return s ? `?${s}` : location.pathname;
}
