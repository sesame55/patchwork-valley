import { describe, expect, it } from 'vitest';
import { cityLights, stationLights } from '../src/game/lights';
import { LETTERS } from '../src/game/letters';
import { parseProgress, type QuestState } from '../src/game/progress';
import { LEVELS, LEVEL_ORDER } from '../src/level';

/* City lights (H01 §18.42): worked out from the save, never stored. */
const src = (levels: string[], quests: Record<string, QuestState> = {}) => ({ finished: new Set(levels), quests });
const all = LEVEL_ORDER.map((L) => L.id);

describe('city lights', () => {
  it('thirteen: eight stations, two errands, three letters', () => {
    expect(cityLights(src([]))).toEqual({ lit: 0, total: 13 });
    expect(LEVEL_ORDER.map((L) => stationLights(L, src([])).length)).toEqual([3, 2, 2, 1, 1, 2, 1, 1]);
    const quests = Object.fromEntries(['valley-kid', 'shop-patcher', ...LETTERS.map((l) => l.id)].map((id) => [id, 'done' as const]));
    expect(cityLights(src(all, quests))).toEqual({ lit: 13, total: 13 });
  });

  it('an old save lights its finished stations; talking or carrying lights nothing', () => {
    const p = parseProgress(JSON.stringify({ levels: all, found: ['post-home-letter'], quests: { 'valley-kid': 'met', 'lane-neighbor': 'met', 'letter-blue': 'met' } }));
    expect(cityLights({ finished: new Set(p.levels), quests: p.quests }).lit).toBe(8);
  });

  it('a letter lights the station it went to', () => {
    const at = (id: string, letter: string) => stationLights(LEVELS[id], src([], { [letter]: 'done' }));
    expect(at('bellows-dyehouse', 'letter-blue')).toEqual([false, true]);
    expect(at('laundry-lane', 'letter-three')).toEqual([false, true]);
    expect(at('old-sheet-valley', 'letter-home')).toEqual([false, false, true]);
    expect(at('inverted-post', 'letter-blue')).toEqual([false]);
  });
});
