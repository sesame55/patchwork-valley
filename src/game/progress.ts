import type { LevelData } from '../level/types';
import { LEVEL_ORDER } from '../level';

/**
 * Chapter progress in localStorage (H01 §07): finished levels and found collectibles.
 * Written only when a level is finished or something is found; repeats are deduplicated by id.
 * If storage is unavailable the game still plays; nothing is kept across reloads.
 */

const KEY = 'patchwork-valley.progress.v1';

export interface Progress {
  levels: string[];
  found: string[];
}

/** The plaza patch board: one cell per collectible (H01 §06.2). */
export const PATCH_BOARD: { id: string; name: string; color: string }[] = [
  { id: 'shop-sample', name: '工坊樣片', color: '#b9824a' },
  { id: 'lane-seat', name: '曬布巷圖樣', color: '#8e3423' },
  { id: 'plaza-ticket', name: '廣場布票', color: '#6e7536' },
];

/**
 * Chapter 2 cloth book (H01 §10): one page per return-trip level. Only the ferry page exists so
 * far; the other ids are reserved for levels 6–8 and stay empty until those levels are built.
 */
export const BOOK_BACK: { id: string; name: string; color: string }[] = [
  { id: 'ferry-ripple', name: '渡口波紋', color: '#3f6f86' },
  { id: 'dye-stamp', name: '染坊印記', color: '#7a3b5a' },
  { id: 'postmark-loop', name: '郵戳線圈', color: '#a8752a' },
  { id: 'home-window', name: '家的窗格', color: '#5f6b33' },
];

/**
 * 線團鼠 (H01 §15.5): the pieces of thread wound onto its yarn ball so far, in story order. A piece
 * is found when that level's critter was befriended (its id is in `found`).
 */
export function yarnPieces(found: Iterable<string>): { part: number; level: LevelData; line: string }[] {
  const has = new Set(found);
  return LEVEL_ORDER.flatMap((L) =>
    L.critter?.yarn && has.has(L.critter.id) ? [{ part: L.critter.yarn.part, level: L, line: L.critter.yarn.line }] : [],
  ).sort((a, b) => a.part - b.part);
}

/** Pieces of the yarn story in all (one per level, H01 §15.5). */
export const YARN_PARTS = 8;

/**
 * The yarn story's closing line, read only once all eight different parts are wound on, whichever
 * came last (H01 §17.5 #2). Part 8 alone no longer says the ball is full.
 */
export const YARN_FULL_LINE = '線團滿了。牠把最後一段接上居民縫好的白線：原來師傅散在城裡的線，連起來就是回家的路。';

/** All eight different yarn parts are found (checked by part number, not by list length). */
export function yarnComplete(found: Iterable<string>): boolean {
  const parts = new Set(yarnPieces(found).map((x) => x.part));
  for (let part = 1; part <= YARN_PARTS; part++) if (!parts.has(part)) return false;
  return true;
}

/** Exploration finds of one level (✦): its critter and its curio toggles, as found ids and names. */
export function exploreItems(level: LevelData): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  if (level.critter) out.push({ id: level.critter.id, name: level.critter.name });
  for (const t of level.toggles ?? []) if (t.curio && t.collect) out.push({ id: t.collect, name: t.name });
  return out;
}

/**
 * Every station in LEVEL_ORDER is finished, checked one by one (never by counting the list: a save
 * may hold ids of levels that no longer exist, or duplicates). H01 §17.5 #3.
 */
export function allStationsDone(levels: Iterable<string>): boolean {
  const has = new Set(levels);
  return LEVEL_ORDER.every((L) => has.has(L.id));
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(): Progress {
  const empty: Progress = { levels: [], found: [] };
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return empty;
    const p = JSON.parse(raw) as Partial<Progress>;
    return {
      levels: Array.isArray(p.levels) ? p.levels.filter((x) => typeof x === 'string') : [],
      found: Array.isArray(p.found) ? p.found.filter((x) => typeof x === 'string') : [],
    };
  } catch {
    return empty;
  }
}

/** Add an id to the list; returns true if it was new. */
export function record(kind: keyof Progress, id: string): boolean {
  const p = loadProgress();
  if (p[kind].includes(id)) return false;
  p[kind].push(id);
  try {
    storage()?.setItem(KEY, JSON.stringify(p));
  } catch {
    // Storage full or blocked: this run still plays.
  }
  return true;
}
