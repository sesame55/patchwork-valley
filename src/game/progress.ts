import type { LevelData } from '../level/types';
import { LEVEL_ORDER } from '../level';
import type { Checkpoint } from './save';

/**
 * Chapter progress in localStorage (H01 §07, §18.2 存檔分層): finished levels and found
 * collectibles, plus (v3.24) the last level played, resident errands, one stable checkpoint per
 * unfinished level, and what has been seen once (story cards, endings, first win cards).
 *
 * Same key as before: an old save with only `levels` and `found` loads as is, the new fields get
 * safe defaults, and nothing already recorded is ever removed. Repeats are deduplicated by id.
 * If storage is unavailable the game still plays; nothing is kept across reloads.
 */

const KEY = 'patchwork-valley.progress.v1';

/** A resident's errand (H01 §17.7): met (first line heard) or done. */
export type QuestState = 'met' | 'done';

export interface Progress {
  levels: string[];
  found: string[];
  /**
   * Level last actually played: set on the first real input in a level (move, jump, a mechanism),
   * never by just opening, refreshing or browsing it. 繼續 goes here (H01 §18.9).
   */
  lastLevel: string | null;
  /** Level last opened, played or not (only for reference; 繼續 never uses it). */
  lastViewed: string | null;
  quests: Record<string, QuestState>;
  /** Stable checkpoint of each unfinished level (save.ts). */
  checkpoints: Record<string, Checkpoint>;
  /** Seen once: story cards, endings, first win cards. */
  seen: string[];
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

/** Everything optional a level keeps for the cloth book: rubbings and the like first, then its ✦ finds. */
export function collectibles(level: LevelData): { id: string; name: string }[] {
  const out: { id: string; name: string }[] = [];
  if (level.sample) out.push({ id: 'shop-sample', name: '補丁樣片' });
  if (level.sorter) out.push({ id: level.sorter.collect, name: '繞圈郵戳' });
  for (const t of level.toggles ?? []) if (t.collect && !t.curio) out.push({ id: t.collect, name: t.name });
  return [...out, ...exploreItems(level)];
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

const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
const isObject = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

function emptyProgress(): Progress {
  return { levels: [], found: [], lastLevel: null, lastViewed: null, quests: {}, checkpoints: {}, seen: [] };
}

/** Parse a stored save, keeping whatever is valid; unknown or broken fields fall back to defaults. */
export function parseProgress(raw: string | null | undefined): Progress {
  const out = emptyProgress();
  if (!raw) return out;
  let p: unknown;
  try {
    p = JSON.parse(raw);
  } catch {
    return out;
  }
  if (!isObject(p)) return out;
  out.levels = strings(p.levels);
  out.found = strings(p.found);
  out.seen = strings(p.seen);
  if (typeof p.lastLevel === 'string') out.lastLevel = p.lastLevel;
  if (typeof p.lastViewed === 'string') out.lastViewed = p.lastViewed;
  if (isObject(p.quests))
    for (const [k, v] of Object.entries(p.quests)) if (v === 'met' || v === 'done') out.quests[k] = v;
  if (isObject(p.checkpoints))
    for (const [k, v] of Object.entries(p.checkpoints))
      if (isObject(v) && v.v === 1 && Array.isArray(v.toggles)) out.checkpoints[k] = v as unknown as Checkpoint;
  return out;
}

export function loadProgress(): Progress {
  try {
    return parseProgress(storage()?.getItem(KEY));
  } catch {
    return emptyProgress();
  }
}

/** Whether progress can be kept across reloads (H01 §18.2: say so before leaving a station). */
export function storageAvailable(): boolean {
  try {
    const st = storage();
    if (!st) return false;
    const k = `${KEY}.probe`;
    st.setItem(k, '1');
    st.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** Read, change, write back. Returns false when storage is blocked (this run still plays). */
function update(change: (p: Progress) => boolean | void): boolean {
  const st = storage();
  if (!st) return false;
  const p = loadProgress();
  if (change(p) === false) return false;
  try {
    st.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/** Add an id to the list; returns true if it was new and is now stored. */
export function record(kind: 'levels' | 'found' | 'seen', id: string): boolean {
  return update((p) => {
    if (p[kind].includes(id)) return false;
    p[kind].push(id);
  });
}

/** The level just opened (browsing, refreshing or the home page count; 繼續 does not use it). */
export function setLastViewed(id: string): void {
  update((p) => {
    if (p.lastViewed === id) return false;
    p.lastViewed = id;
  });
}

/** The level being actually played (call on the first real input there, not on load). */
export function setLastLevel(id: string): void {
  update((p) => {
    if (p.lastLevel === id) return false;
    p.lastLevel = id;
  });
}

/** Errand progress only moves forward: met → done, never back. */
export function setQuest(id: string, state: QuestState): void {
  update((p) => {
    if (p.quests[id] === 'done' || p.quests[id] === state) return false;
    p.quests[id] = state;
  });
}

/** Keep this level's stable checkpoint (written only when it changed). */
export function saveCheckpoint(levelId: string, c: Checkpoint): void {
  update((p) => {
    if (JSON.stringify(p.checkpoints[levelId]) === JSON.stringify(c)) return false;
    p.checkpoints[levelId] = c;
  });
}

export function clearCheckpoint(levelId: string): void {
  update((p) => {
    if (!(levelId in p.checkpoints)) return false;
    delete p.checkpoints[levelId];
  });
}
