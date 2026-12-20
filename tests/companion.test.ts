import { describe, expect, it } from 'vitest';
import { YARN_PARTS, yarnPieces } from '../src/game/progress';
import { LEVEL_ORDER } from '../src/level';
import { oldSheetValley } from '../src/level/oldSheetValley';

/*
 * 線團鼠 (H01 §15.5): the cross-level companion's pieces of thread. Written without running: the
 * user has another AI run verification.
 */

describe('線團鼠 · pieces of thread', () => {
  it('level 1 has the first piece, under the old save id', () => {
    const C = oldSheetValley.critter!;
    expect(C.id).toBe('valley-mouse');
    expect(C.name).toBe('線團鼠');
    expect(C.yarn?.part).toBe(1);
  });

  it('a piece counts only once its level’s 線團鼠 is befriended', () => {
    expect(yarnPieces([])).toEqual([]);
    expect(yarnPieces(['valley-pocket'])).toEqual([]);
    const got = yarnPieces(['valley-mouse']);
    expect(got).toHaveLength(1);
    expect(got[0].part).toBe(1);
    expect(got[0].level).toBe(oldSheetValley);
  });

  it('parts are unique, within 1–8, and in story order', () => {
    const parts = LEVEL_ORDER.flatMap((L) => (L.critter?.yarn ? [L.critter.yarn.part] : []));
    expect(new Set(parts).size).toBe(parts.length);
    for (const p of parts) {
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(YARN_PARTS);
    }
    const all = yarnPieces(LEVEL_ORDER.flatMap((L) => (L.critter ? [L.critter.id] : [])));
    expect(all.map((x) => x.part)).toEqual([...parts].sort((a, b) => a - b));
  });
});
