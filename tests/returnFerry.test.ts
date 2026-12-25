import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { gateOpen, lineLength, raftDocked } from '../src/game/reel';
import { returnFerry as L } from '../src/level/returnFerry';

/*
 * 回線渡口 (H01 §10–11). Written without running (the user has another AI run verification);
 * positions follow src/level/returnFerry.ts, so tune the walk targets there first if one fails.
 */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
function walkUntil(g: Game, move: number, done: () => boolean, max = 12) {
  for (let t = 0; t < max && !done(); t += DT) g.update(DT, { move, jump: false });
  tick(g, 0.2);
  return done();
}
const p = (g: Game) => g.state.player;
/** Put the actor at a spot (tests only); the caller ticks. */
function place(g: Game, x: number, y: number, grounded: boolean) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded, onCloth: false });
}
const R = L.reel!;
const F = L.ferry!;

/** Walk to a bank x (left of the gate) and stop there. */
function walkTo(g: Game, x: number, tol = 0.15) {
  const dir = p(g).x < x ? 1 : -1;
  expect(walkUntil(g, dir, () => Math.abs(p(g).x - x) < tol || (dir > 0 ? p(g).x > x : p(g).x < x))).toBe(true);
}

function hook(g: Game) {
  walkTo(g, R.handle.x);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.hooked).toBe(true);
}

/** Hooked, two teeth pulled from the pad, latched at the check. */
function dockAndLatch(g: Game) {
  hook(g);
  walkTo(g, (R.pad.minX + R.pad.maxX) / 2);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  expect(raftDocked(g, 'near')).toBe(true);
  walkTo(g, R.check.x);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.latched).toBe(true);
  tick(g, 0.5);
}

/** From a latched dock: wind the line back and step onto the raft. */
function board(g: Game) {
  expect(g.cut()).toBe(true);
  expect(g.state.reel.hooked).toBe(false);
  expect(walkUntil(g, 1, () => g.region() === 'raft' && p(g).x > F.xs[F.xs.length - 1] - 0.2)).toBe(true);
}

describe('回線渡口 · body line and reel', () => {
  it('has no cloth bridge: 1/2, E/Q and X explain the body line instead', () => {
    const g = new Game(L);
    expect(g.thread('upper')).toBe(false);
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.cut()).toBe(false);
    expect(g.state.anchor).toBe('hang');
    expect(guidance(g).title).toBe('掛上身線');
  });

  it('pulls only on the pad, one tooth per press, and the raft follows the teeth', () => {
    const g = new Game(L);
    hook(g);
    expect(g.adjustTension(0.2)).toBe(false); // still at the handle, off the pad
    expect(g.state.reel.teeth).toBe(0);
    walkTo(g, (R.pad.minX + R.pad.maxX) / 2);
    expect(g.adjustTension(0.2)).toBe(true);
    tick(g, 0.6);
    expect(g.state.ferry.raftX).toBeCloseTo(F.xs[1], 2);
    expect(g.adjustTension(-0.2)).toBe(true); // unlatched: Q eases one tooth back
    tick(g, 0.6);
    expect(g.state.ferry.raftX).toBeCloseTo(F.xs[0], 2);
  });

  it('a quick second press while a tooth is still moving is pulled once that tooth lands', () => {
    const g = new Game(L);
    hook(g);
    walkTo(g, (R.pad.minX + R.pad.maxX) / 2);
    expect(g.adjustTension(0.2)).toBe(true);
    expect(g.adjustTension(0.2)).toBe(false); // the first tooth is still moving: kept for later
    expect(g.adjustTension(0.2)).toBe(false); // only one press is kept
    expect(g.state.reel.teeth).toBe(1);
    tick(g, 0.6);
    expect(g.state.reel.teeth).toBe(2);
    tick(g, 0.6);
    expect(raftDocked(g, 'near')).toBe(true);
    expect(g.reelQueued).toBe(0);
  });

  it('a kept press is dropped when the line is wound back', () => {
    const g = new Game(L);
    hook(g);
    walkTo(g, (R.pad.minX + R.pad.maxX) / 2);
    expect(g.adjustTension(0.2)).toBe(true);
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.cut()).toBe(true);
    tick(g, 1.2);
    expect(g.reelQueued).toBe(0);
    expect(g.state.reel.teeth).toBe(0);
  });

  it('latches only at full teeth; the gate opens and the basket boards', () => {
    const g = new Game(L);
    hook(g);
    walkTo(g, R.check.x);
    expect(g.interact()).toBe(false); // 0/2 teeth: not ready
    expect(g.state.reel.latched).toBe(false);
    const g2 = new Game(L);
    dockAndLatch(g2);
    expect(gateOpen(g2)).toBe(true);
    expect(g2.state.ferry.gate).toBeGreaterThan(0.9);
    expect(g2.state.ferry.basket).toBe('raft');
  });

  it('Q is refused while latched; X keeps a latched raft and returns an unlatched one', () => {
    const g = new Game(L);
    dockAndLatch(g);
    walkTo(g, (R.pad.minX + R.pad.maxX) / 2);
    expect(g.adjustTension(-0.2)).toBe(false);
    expect(g.state.reel.teeth).toBe(2);
    expect(g.cut()).toBe(true);
    tick(g, 0.6);
    expect(raftDocked(g, 'near')).toBe(true);

    const h = new Game(L);
    hook(h);
    walkTo(h, (R.pad.minX + R.pad.maxX) / 2);
    h.adjustTension(0.2);
    tick(h, 0.6);
    expect(h.cut()).toBe(true);
    expect(h.state.reel.teeth).toBe(0);
    tick(h, 0.6);
    expect(raftDocked(h, 'far')).toBe(true);
  });

  // Split per H01 §15.10: walking off the raft edge, the line is already 3.613 long before the
  // splash (over 3.6), so that path is the in-air case. Both tests place the actor directly so the
  // result doesn't hang on walking speed or the fall arc.
  it('in the air past 3.6 the line winds itself back (latched raft stays)', () => {
    const g = new Game(L);
    dockAndLatch(g);
    // Above the river near the far bank: waist (1.55, 1.02) → 3.72 from the handle.
    place(g, 1.55, 0.6, false);
    tick(g, 0.05);
    expect(g.state.reel.hooked).toBe(false);
    expect(g.state.notice).toContain('自動收回');
    expect(g.state.reel.latched).toBe(true);
    expect(raftDocked(g, 'near')).toBe(true);
  });

  it('landed under 3.6: walking away is stopped, the line holds, the ladder winds it back', () => {
    const g = new Game(L);
    dockAndLatch(g);
    // In the river, clear of the docked raft (its edge is at X 0): waist (0.3, 0.42) → 2.97.
    place(g, 0.3, 0, true);
    expect(g.state.reel.hooked).toBe(true);
    expect(lineLength(g)).toBeLessThan(R.maxLength);
    tick(g, 2, { move: 1, jump: false });
    expect(g.state.reel.hooked).toBe(true);
    expect(lineLength(g)).toBeLessThanOrEqual(R.maxLength + 0.05);
    expect(p(g).x).toBeLessThan(1.2);
    // Back to the ladder: climbing retracts the line, the latched raft stays.
    expect(walkUntil(g, -1, () => g.state.climb !== null, 8)).toBe(true);
    expect(g.state.reel.hooked).toBe(false);
    tick(g, 1.5);
    expect(g.state.climb).toBe(null);
    expect(p(g).y).toBeCloseTo(2, 1);
    expect(p(g).x).toBeLessThan(-1.72);
    expect(raftDocked(g, 'near')).toBe(true);
  });
});

describe('回線渡口 · ferry', () => {
  it('the winder refuses while the line is hooked', () => {
    const g = new Game(L);
    dockAndLatch(g);
    expect(walkUntil(g, 1, () => g.region() === 'raft' && p(g).x > F.xs[F.xs.length - 1] - 0.2)).toBe(true);
    expect(g.interact()).toBe(false);
    expect(g.state.ferry.riding).toBe(0);
  });

  it('rides across carrying the player, then the handover wins', () => {
    const g = new Game(L);
    dockAndLatch(g);
    board(g);
    const before = p(g).x;
    expect(g.interact()).toBe(true);
    expect(g.state.ferry.riding).toBe(1);
    tick(g, F.rideSeconds + 0.5);
    expect(raftDocked(g, 'far')).toBe(true);
    expect(g.region()).toBe('raft');
    expect(p(g).x - before).toBeCloseTo(F.xs[0] - F.xs[F.xs.length - 1], 1);
    walkTo(g, L.toggles!.find((t) => t.handover)!.spot.x);
    expect(g.interact()).toBe(true);
    expect(g.state.ferry.basket).toBe('handed');
    expect(g.state.won).toBe(true);
    // The receiver takes it and says so (H01 §18.60).
    expect(g.state.ferry.basket).toBe('handed');
    expect(g.state.talk?.id).toBe('ferry-receiver');
  });

  it('a raft sent back with the basket can be recalled with the bell', () => {
    const g = new Game(L);
    dockAndLatch(g);
    g.cut();
    walkTo(g, R.check.x);
    expect(g.interact()).toBe(true); // unlatch with no line: back to the far bank
    tick(g, 1);
    expect(raftDocked(g, 'far')).toBe(true);
    expect(g.state.ferry.basket).toBe('raft');
    walkTo(g, F.bell.x);
    expect(g.interact()).toBe(true);
    tick(g, F.rideSeconds + 0.5);
    expect(raftDocked(g, 'near')).toBe(true);
    expect(g.state.reel.latched).toBe(true);
  });

  it('the rubbing board works only while the raft waits mid-river', () => {
    const g = new Game(L);
    const rub = L.toggles!.find((t) => t.id === 'ripple')!;
    walkTo(g, rub.spot.x, 0.1);
    expect(g.interact()).toBe(false);
    hook(g);
    walkTo(g, (R.pad.minX + R.pad.maxX) / 2);
    g.adjustTension(0.2);
    tick(g, 0.6);
    walkTo(g, rub.spot.x, 0.1);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.ripple).toBe(true);
  });

  it('R resets reel and ferry', () => {
    const g = new Game(L);
    dockAndLatch(g);
    g.reset();
    expect(g.state.reel).toMatchObject({ hooked: false, teeth: 0, latched: false });
    expect(g.state.ferry.basket).toBe('bank');
    expect(g.state.ferry.raftX).toBeCloseTo(F.xs[0], 5);
  });
});
