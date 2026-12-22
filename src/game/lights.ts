import { LEVEL_ORDER } from '../level';
import type { LevelData } from '../level/types';
import { LETTERS } from './letters';
import type { QuestState } from './progress';

/**
 * City lights (H01 §18.42): one window on the city map for each station mended, errand done and
 * letter delivered. Worked out from the save every time, never stored, so old saves light up as they
 * should. The crooked window is not one of them: it waits for its people.
 */
export interface LightSource {
  finished: ReadonlySet<string>;
  quests: Readonly<Record<string, QuestState>>;
}

/** This station's windows in order: the station itself, its errand, the letter sent there. */
export function stationLights(level: LevelData, p: LightSource): boolean[] {
  const people = level.residents ?? [];
  return [
    p.finished.has(level.id),
    ...people.filter((r) => r.quest).map((r) => p.quests[r.id] === 'done'),
    ...LETTERS.filter((l) => people.some((r) => r.id === l.to)).map((l) => p.quests[l.id] === 'done'),
  ];
}

export function cityLights(p: LightSource): { lit: number; total: number } {
  const all = LEVEL_ORDER.flatMap((L) => stationLights(L, p));
  return { lit: all.filter(Boolean).length, total: all.length };
}
