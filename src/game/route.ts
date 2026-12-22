import { LEVEL_ORDER } from '../level';
import { DOORS } from './doors';

/**
 * The way between two stations along the mended road (H01 §18.45), for the city map: which stretches
 * it takes and through which door you come in at the end. Stretch i runs from station i to i + 1 and is
 * mended once station i is finished; the last one closes the loop, 08 to 01.
 */
export interface Route {
  /** Stretches in walking order. */
  steps: number[];
  /** 1 along the station numbers, −1 back. */
  dir: 1 | -1;
  /**
   * The neighbour's door that leads into the target (what ?from= names), so you stand on the side you
   * came from. None over the loop's last stretch: 01 and 08 have no door there.
   */
  from?: string;
}

const N = LEVEL_ORDER.length;

/** The shortest mended way from station a to b (by index), or undefined when a stretch is still open. */
export function routeTo(a: number, b: number, finished: ReadonlySet<string>): Route | undefined {
  if (a === b || a < 0 || b < 0) return undefined;
  const walk = (dir: 1 | -1): Route | undefined => {
    const steps: number[] = [];
    let last = a;
    for (let i = a; i !== b; i = (i + dir + N) % N) {
      const s = dir === 1 ? i : (i - 1 + N) % N;
      if (!finished.has(LEVEL_ORDER[s].id)) return undefined;
      steps.push(s);
      last = i;
    }
    const from = DOORS.find((d) => d.level === LEVEL_ORDER[last].id && d.to.level === LEVEL_ORDER[b].id)?.id;
    return { steps, dir, from };
  };
  // The plain road first: the loop only when it is really shorter.
  const [plain, round] = b > a ? [walk(1), walk(-1)] : [walk(-1), walk(1)];
  return plain && round && round.steps.length < plain.steps.length ? round : (plain ?? round);
}
