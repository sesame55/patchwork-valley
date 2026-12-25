import { describe, expect, it } from 'vitest';
import { STIFF } from '../src/game/cloth';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { patchShop as L } from '../src/level/patchShop';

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
const tighten = (g: Game, n = 2) => {
  for (let i = 0; i < n; i++) g.adjustTension(0.2);
};
const p = (g: Game) => g.state.player;

/** Bridge taut on the upper eyelet, player walked onto the right platform. */
function crossBridge(g: Game) {
  g.thread('upper');
  tighten(g);
  tick(g, 1);
  expect(walkUntil(g, 1, () => g.region() === 'right' && p(g).x > 2.4)).toBe(true);
}

describe('補丁工坊 · tool rack', () => {
  it('rack follows bridge tension, latches only at the top, and stays up once latched', () => {
    const g = new Game(L);
    g.thread('upper');
    tick(g, 1);
    const low = g.rackTarget();
    g.adjustTension(0.2);
    tick(g, 1);
    expect(g.rackTarget()).toBeGreaterThan(low); // one step = visible movement
    expect(g.rackAtTop).toBe(false);
    g.adjustTension(0.2);
    tick(g, 1);
    expect(g.rackAtTop).toBe(true);
    expect(walkUntil(g, 1, () => Math.abs(p(g).x - L.rack!.check.x) < 0.2 && g.region() === 'right')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.latched).toBe(true);
    g.cut();
    tick(g, 1.5);
    expect(g.rackTarget()).toBe(1);
    expect(g.state.rack).toBeGreaterThan(0.95);
  });

  it('cutting before latching lowers the rack; a slack bridge cannot latch', () => {
    const g = new Game(L);
    crossBridge(g);
    walkUntil(g, 1, () => Math.abs(p(g).x - L.rack!.check.x) < 0.2);
    g.adjustTension(-0.2);
    tick(g, 1);
    expect(g.state.tension).toBeLessThan(STIFF);
    expect(g.interact()).toBe(false);
    expect(g.state.latched).toBe(false);
    g.cut();
    tick(g, 1.5);
    expect(g.state.rack).toBeLessThan(0.05);
  });
});

describe('補丁工坊 · door and exit', () => {
  it('the door bar explains what is missing and the gate blocks until fully open', () => {
    const g = new Game(L);
    Object.assign(g.state, { flipped: true, flap: 1 });
    g.thread('lower');
    tick(g, 1);
    p(g).x = L.doorBar!.x;
    p(g).y = L.doorBar!.y;
    tick(g, 0.1);
    expect(g.interact()).toBe(false); // rack not latched
    expect(g.state.doorOpening).toBe(false);
    walkUntil(g, 1, () => false, 3);
    expect(p(g).x).toBeLessThan(L.exit.gate!.minX);
    g.state.latched = true;
    walkUntil(g, -1, () => Math.abs(p(g).x - L.doorBar!.x) < 0.2);
    expect(g.interact()).toBe(true);
    // The door hangs from the ramp's pull (H01 §18.69): as high as the line is tight, down again when it is let go.
    g.adjustTension(0.6 - g.state.tension);
    tick(g, L.doorBar!.openSeconds + 0.2);
    expect(g.state.door).toBeCloseTo(0.6);
    expect(g.state.unlocked).toBe(false);
    expect(guidance(g).text).toContain('按 E');
    g.cut();
    tick(g, L.doorBar!.openSeconds + 0.2);
    expect(g.state.door).toBe(0);
    expect(guidance(g).title).toBe('把布接回低扣眼');
    g.thread('lower');
    g.adjustTension(-1);
    tick(g, 1);
    g.adjustTension(1);
    tick(g, L.doorBar!.openSeconds * 0.5);
    expect(g.state.unlocked).toBe(false); // still animating: gate still solid
    walkUntil(g, 1, () => false, 0.3); // shorter than the remaining opening time
    expect(p(g).x).toBeLessThan(L.exit.gate!.minX);
    tick(g, L.doorBar!.openSeconds);
    expect(g.state.unlocked).toBe(true);
    g.adjustTension(-1); // at the top it stays
    tick(g, 1);
    expect(g.state.door).toBe(1);
    expect(walkUntil(g, 1, () => g.state.won)).toBe(true);
  });

  it('walking past the exit X on the upper platform does not win', () => {
    const g = new Game(L);
    g.state.unlocked = true;
    crossBridge(g);
    walkUntil(g, 1, () => false, 3);
    expect(p(g).x).toBeGreaterThan(L.exit.x);
    expect(g.state.won).toBe(false);
  });

  it('the lower floor runs under the platform, whose underside stops jumps', () => {
    const g = new Game(L);
    Object.assign(g.state, { flipped: true, flap: 1 });
    g.thread('lower');
    tick(g, 1);
    p(g).x = 3.0;
    p(g).y = L.exit.y;
    tick(g, 0.1);
    expect(g.region()).toBe('valley');
    for (let i = 0; i < 120; i++) {
      g.update(DT, { move: 0, jump: i === 0 });
      expect(p(g).y + 0.9).toBeLessThanOrEqual(2.2 + 1e-6);
    }
  });
});

describe('補丁工坊 · side path sample', () => {
  it('only reachable from the dip of a slack bridge; tighten to leave', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    walkUntil(g, 1, () => Math.abs(p(g).x) < 0.1);
    expect(g.interactions().some((i) => i.id === 'sample')).toBe(false); // taut bridge is too high
    expect(guidance(g).hint).toBe('這塊補丁比橋低一截');
    g.adjustTension(-0.2);
    tick(g, 1.5);
    expect(p(g).y).toBeGreaterThanOrEqual(L.sample!.minY);
    expect(p(g).y).toBeLessThanOrEqual(L.sample!.maxY);
    expect(g.interact()).toBe(true);
    expect(g.state.sample).toBe(true);
    g.adjustTension(0.2);
    tick(g, 1);
    expect(walkUntil(g, 1, () => g.region() === 'right')).toBe(true);
  });
});

describe('補丁工坊 · full routes', () => {
  it('main route: bridge → latch → flip → cut and drop → ramp → door → exit', () => {
    const g = new Game(L);
    crossBridge(g);
    expect(walkUntil(g, 1, () => Math.abs(p(g).x - L.rack!.check.x) < 0.2)).toBe(true);
    expect(g.interact()).toBe(true);
    expect(walkUntil(g, 1, () => g.canFlip())).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.flipped).toBe(true);
    g.cut();
    tick(g, 1);
    expect(walkUntil(g, -1, () => g.region() === 'valley')).toBe(true);
    expect(g.thread('lower')).toBe(true);
    tick(g, 1);
    expect(walkUntil(g, 1, () => Math.abs(p(g).x - L.doorBar!.x) < 0.2)).toBe(true);
    expect(g.interact()).toBe(true);
    g.adjustTension(1);
    tick(g, L.doorBar!.openSeconds + 0.2);
    expect(walkUntil(g, 1, () => g.state.won)).toBe(true);
  });

  it('early fall: aux rope flip → ramp home → bridge → latch → ramp down → door', () => {
    const g = new Game(L);
    g.thread('upper');
    tick(g, 1);
    g.cut();
    tick(g, 0.2);
    // Drop off the left bank lip into the lower level.
    p(g).x = -1.6;
    p(g).y = L.solids[2].top;
    tick(g, 0.2);
    expect(g.region()).toBe('valley');
    expect(walkUntil(g, 1, () => g.canFlip())).toBe(true);
    expect(g.interact()).toBe(true);
    tick(g, 0.6); // the cover has to swing clear of the low eyelet first
    g.thread('lower');
    tick(g, 1);
    expect(walkUntil(g, 1, () => p(g).x > 1.6)).toBe(true);
    expect(walkUntil(g, -1, () => g.region() === 'left')).toBe(true);
    // Door bar without the rack: refuses.
    crossBridge(g);
    expect(walkUntil(g, 1, () => Math.abs(p(g).x - L.rack!.check.x) < 0.2)).toBe(true);
    expect(g.interact()).toBe(true);
    // From the right platform: switch straight to the ramp is fine, then drop and walk to the bar.
    g.cut();
    tick(g, 0.5);
    expect(walkUntil(g, -1, () => g.region() === 'valley')).toBe(true);
    g.thread('lower');
    tick(g, 1);
    expect(walkUntil(g, 1, () => Math.abs(p(g).x - L.doorBar!.x) < 0.2)).toBe(true);
    expect(g.interact()).toBe(true);
    g.adjustTension(1);
    tick(g, L.doorBar!.openSeconds + 0.2);
    expect(walkUntil(g, 1, () => g.state.won)).toBe(true);
  });

  it('reset clears every mechanism', () => {
    const g = new Game(L);
    Object.assign(g.state, { latched: true, flipped: true, doorOpening: true, door: 0.5, sample: true, unlocked: true });
    g.reset();
    const s = g.state;
    expect([s.latched, s.flipped, s.doorOpening, s.sample, s.unlocked]).toEqual([false, false, false, false, false]);
    expect(s.door).toBe(0);
    expect(s.rack).toBe(0);
  });
});
