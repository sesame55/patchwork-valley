import { describe, expect, it } from 'vitest';
import { DOORS, arrivalDoor } from '../src/game/doors';
import { basketWaiting } from '../src/game/letters';
import { routeTo } from '../src/game/route';
import { LEVEL_ORDER } from '../src/level';
import { seamBetween } from '../src/ui/seam';

/* Walking along the road from the city map (H01 §18.45). */
const id = (i: number) => LEVEL_ORDER[i].id;
const done = (...i: number[]) => new Set(i.map(id));
const all = done(0, 1, 2, 3, 4, 5, 6, 7);

describe('the way between two stations', () => {
  it('passes every station between, and comes in by the neighbour’s door', () => {
    expect(routeTo(1, 4, all)).toEqual({ steps: [1, 2, 3], dir: 1, from: 'plaza-east' });
    expect(routeTo(5, 2, all)).toEqual({ steps: [4, 3, 2], dir: -1, from: 'plaza-west' });
  });

  it('every route ends at a door the level really lets you in by', () => {
    for (let a = 0; a < 8; a++)
      for (let b = 0; b < 8; b++) {
        const r = routeTo(a, b, all);
        if (a === b) { expect(r).toBeUndefined(); continue; }
        expect(r!.steps.length, `${a}→${b}`).toBeLessThanOrEqual(4);
        const overLoop = r!.steps.at(-1) === 7;
        expect(!!r!.from).toBe(!overLoop);
        if (!r!.from) continue;
        expect(DOORS.find((d) => d.id === r!.from)!.dir).toBe(r!.dir);
        expect(arrivalDoor(id(b), r!.from, all)?.dir).toBe(-r!.dir);
      }
  });

  it('never over a stretch that is not mended', () => {
    expect(routeTo(0, 2, done(0))).toBeUndefined();
    expect(routeTo(0, 1, done(0))?.steps).toEqual([0]); // the next, still unfinished station
    expect(routeTo(3, 5, done(0, 1, 2, 3, 5))).toBeUndefined();
    expect(routeTo(1, 0, new Set())).toBeUndefined();
    // The loop only counts once 08 is finished; then 08 and 01 are neighbours.
    expect(routeTo(7, 0, done(0, 1, 2, 3, 4, 5, 6))?.steps).toHaveLength(7);
    expect(routeTo(7, 0, all)).toEqual({ steps: [7], dir: 1, from: undefined });
    expect(routeTo(0, 7, all)).toEqual({ steps: [7], dir: -1, from: undefined });
  });

  it('the cloth names where you set out and where you go, not the doors between', () => {
    const s = seamBetween(id(5), id(2), -1);
    expect(s.html).toMatch(/03.*←.*06/);
    expect(s.html).not.toContain(LEVEL_ORDER[3].name);
  });

  it('07 carries a letter mark only while its basket is full', () => {
    expect(basketWaiting(false, {})).toBe(false);
    expect(basketWaiting(true, {})).toBe(true);
    expect(basketWaiting(true, { 'letter-blue': 'met', 'letter-three': 'done' })).toBe(false);
  });
});
