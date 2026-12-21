import { describe, expect, it } from 'vitest';
import { DOORS, DOOR_HOLD, DOOR_SETTLE, DoorSense, arrivalDoor, doorBlocked, doorsOf, placeAtDoor } from '../src/game/doors';
import { Game, type Input } from '../src/game/game';
import { applyRepaired } from '../src/game/save';
import { LEVELS } from '../src/level';
import { oldSheetValley } from '../src/level/oldSheetValley';
import { patchShop } from '../src/level/patchShop';

/* H01 §18.2: walking 01 ↔ 02 through paired doors, one level loaded at a time. */

const DT = 1 / 120;
const none = new Set<string>();
const valleyDone = new Set([oldSheetValley.id]);

/** Step the game and the door sensor together, as main.ts does; returns the door left through. */
function walk(g: Game, sense: DoorSense, seconds: number, move: number) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const out = sense.step(DT, move);
    if (out) return out;
    g.update(DT, { move, jump: false } satisfies Input);
  }
  return undefined;
}

/** A level opened as main.ts would: mended when finished, then placed at the door it came in through. */
function arrive(levelId: string, from: string | null, finished: Set<string>) {
  const g = new Game(LEVELS[levelId]);
  if (finished.has(levelId)) {
    g.afterReset = applyRepaired;
    g.reset();
  }
  const door = arrivalDoor(levelId, from, finished);
  if (door) placeAtDoor(g, door);
  const fin = new Set([...finished, ...(g.state.won ? [levelId] : [])]);
  return { g, door, sense: new DoorSense(g, () => fin) };
}

describe('door table', () => {
  it('a hand-typed ?from never skips progress: the road must already be mended', () => {
    // Nothing finished: neither side of 01↔02 is open, so both fall back to the usual spawn.
    expect(arrivalDoor('patch-shop', 'valley-east', new Set())).toBeUndefined();
    expect(arrivalDoor('old-sheet-valley', 'shop-west', new Set())).toBeUndefined();
    // Another level finished does not open this road.
    expect(arrivalDoor('patch-shop', 'valley-east', new Set(['patch-shop', 'laundry-lane']))).toBeUndefined();
    // A fresh save opening 02 with ?from=valley-east starts at the spawn, not won, nothing filled in.
    const { g, door } = arrive('patch-shop', 'valley-east', new Set());
    expect(door).toBeUndefined();
    expect(g.state.won).toBe(false);
    expect(g.state.player.x).toBeCloseTo(LEVELS['patch-shop'].spawn.x);
  });

  it('every door pairs with a door that pairs back', () => {
    for (const d of DOORS) {
      const other = DOORS.find((o) => o.id === d.to.door)!;
      expect(other, d.id).toBeDefined();
      expect(other.level).toBe(d.to.level);
      expect(other.to.door).toBe(d.id);
      expect(other.dir).toBe(-d.dir);
      expect(LEVELS[d.level]).toBeDefined();
    }
  });

  it('only a legal neighbour counts as an arrival', () => {
    const open = new Set(['old-sheet-valley']);
    expect(arrivalDoor('patch-shop', 'valley-east', open)?.id).toBe('shop-west');
    expect(arrivalDoor('old-sheet-valley', 'shop-west', open)?.id).toBe('valley-east');
    expect(arrivalDoor('laundry-lane', 'valley-east', open)).toBeUndefined();
    expect(arrivalDoor('patch-shop', 'shop-west', open)).toBeUndefined();
    expect(arrivalDoor('patch-shop', 'nowhere', open)).toBeUndefined();
    expect(arrivalDoor('patch-shop', null, open)).toBeUndefined();
  });

  it('every arrival point is safe ground outside its door, facing into the level', () => {
    for (const d of DOORS) {
      const g = new Game(LEVELS[d.level]);
      g.afterReset = applyRepaired; // the far side of a door is usually mended
      g.reset();
      placeAtDoor(g, d);
      expect(d.arrive.x < d.zone.minX || d.arrive.x > d.zone.maxX, d.id).toBe(true);
      expect(g.state.player.facing).toBe(-d.dir);
      for (let i = 0; i < 120; i++) g.update(DT, { move: 0, jump: false });
      expect(g.state.player.grounded, d.id).toBe(true);
      expect(g.state.player.y).toBeCloseTo(d.arrive.y, 5);
      expect(g.state.player.x).toBeCloseTo(d.arrive.x, 5);
      // The old exit never fires again on arrival.
      expect(g.state.won).toBe(true);
    }
  });
});

describe('leaving through a door', () => {
  it('01 → 02: walking into the workshop door for DOOR_HOLD leaves; walking back cancels', () => {
    const { g, sense } = arrive('old-sheet-valley', 'shop-west', valleyDone);
    // Up to the door's edge, then a short push and a step back: nothing happens.
    expect(walk(g, sense, 0.25, 1)).toBeUndefined(); // still settling / outside
    Object.assign(g.state.player, { x: 5.25 });
    expect(walk(g, sense, DOOR_HOLD * 0.6, 1)).toBeUndefined();
    expect(walk(g, sense, 0.05, -1)).toBeUndefined();
    expect(walk(g, sense, DOOR_HOLD * 0.6, 0)).toBeUndefined();
    // Then a full push.
    Object.assign(g.state.player, { x: 5.4 });
    const out = walk(g, sense, DOOR_HOLD + 0.1, 1);
    expect(out?.id).toBe('valley-east');
    expect(out?.to.level).toBe('patch-shop');
  });

  it('a door you are standing in does not send you back until you have stepped out once', () => {
    const g = new Game(patchShop);
    const west = doorsOf('patch-shop')[0];
    Object.assign(g.state.player, { x: west.zone.minX + 0.1, y: west.zone.y });
    const sense = new DoorSense(g, () => valleyDone);
    expect(walk(g, sense, DOOR_SETTLE + DOOR_HOLD + 0.3, -1)).toBeUndefined();
    // Out of the zone, then back in: now it works.
    expect(walk(g, sense, 0.6, 1)).toBeUndefined();
    expect(walk(g, sense, 1.5, -1)?.id).toBe('shop-west');
  });

  it('no door right after loading, even when pushing into it', () => {
    const g = new Game(patchShop);
    const sense = new DoorSense(g, () => valleyDone);
    // Armed on the first step (standing outside), then straight into the zone, pushing.
    sense.step(DT, 0);
    Object.assign(g.state.player, { x: -5.3 });
    let left;
    let t = 0;
    for (; t < DOOR_SETTLE + DOOR_HOLD + 0.2 && !left; t += DT) left = sense.step(DT, -1);
    expect(left?.id).toBe('shop-west');
    expect(t).toBeGreaterThan(DOOR_SETTLE + DOOR_HOLD - 3 * DT);
  });

  it('a first clear of 01 ends on its win card: the workshop door waits for the win', () => {
    const g = new Game(oldSheetValley);
    const east = doorsOf('old-sheet-valley')[0];
    expect(doorBlocked(g, east, none)).toBe('這段路還沒修通');
    // Finished in an earlier run but replayed from scratch (重新挑戰): still the win first.
    expect(doorBlocked(g, east, valleyDone)).toBe('先走完這一關');
    g.state.won = true;
    expect(doorBlocked(g, east, valleyDone)).toBe('完成卡還開著');
    g.roam();
    expect(doorBlocked(g, east, valleyDone)).toBe('');
  });

  it('02 back to 01 only once 01 is mended, and never mid-air or with the line out', () => {
    const g = new Game(patchShop);
    const west = doorsOf('patch-shop')[0];
    expect(doorBlocked(g, west, none)).toBe('這段路還沒修通');
    expect(doorBlocked(g, west, valleyDone)).toBe('');
    g.state.player.grounded = false;
    expect(doorBlocked(g, west, valleyDone)).toBe('先站穩');
    g.state.player.grounded = true;
    g.state.reel.hooked = true;
    expect(doorBlocked(g, west, valleyDone)).toContain('身線');
  });
});

describe('01 ↔ 02 three round trips', () => {
  it('no replay of the win, no reward twice, never stuck', () => {
    let at = 'old-sheet-valley';
    let from: string | null = 'shop-west';
    const finished = new Set(valleyDone);
    const trips: string[] = [];
    for (let i = 0; i < 6; i++) {
      const { g, door, sense } = arrive(at, from, finished);
      expect(door?.level).toBe(at);
      const wonBefore = g.state.won;
      // Walk toward the paired door until it is left (8 s is plenty for either side).
      const dir = door!.dir;
      const out = walk(g, sense, 8, dir);
      expect(out, `${at} trip ${i}`).toBeDefined();
      // 02 is not finished: walking through never wins it; 01 stays as it was (mended, won).
      expect(g.state.won).toBe(wonBefore);
      if (at === 'patch-shop') expect(g.state.won).toBe(false);
      trips.push(`${at}→${out!.to.level}`);
      from = out!.id;
      at = out!.to.level;
    }
    expect(trips).toEqual([
      'old-sheet-valley→patch-shop',
      'patch-shop→old-sheet-valley',
      'old-sheet-valley→patch-shop',
      'patch-shop→old-sheet-valley',
      'old-sheet-valley→patch-shop',
      'patch-shop→old-sheet-valley',
    ]);
  });
});
