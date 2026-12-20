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
