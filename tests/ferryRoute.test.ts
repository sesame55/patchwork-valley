import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { toggleReady } from '../src/game/reel';
import { applyRepaired, capture, restore } from '../src/game/save';
import { returnFerry as L } from '../src/level/returnFerry';

/* H01 §18.50: level 5's walk along the cart track, over the river. */

const DT = 1 / 120;
const tick = (g: Game, s: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
const p = (g: Game) => g.state.player;
const put = (g: Game, x: number, y: number) => {
  Object.assign(p(g), { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
};
/** Hold a direction, hopping at ledges, until `done`. */
function go(g: Game, move: number, done: () => boolean, max = 12): boolean {
  for (let t = 0; t < max && !done(); t += DT) {
    const edge = p(g).grounded && !g.surfacesAt(p(g).x + move * 0.12).some((h) => Math.abs(h - p(g).y) < 0.25);
    g.update(DT, { move, jump: edge });
  }
  return done();
}
const up = L.climbs!.find((c) => c.id === 'up')!;
const down = L.climbs!.find((c) => c.id === 'down')!;
const roof = L.solids.filter((b) => b.style === 'roof');
/** Walk (and hop) to `x`, back again if the last hop went past it. */
const reach = (g: Game, x: number) => {
  for (let i = 0; i < 3 && !(p(g).grounded && Math.abs(p(g).x - x) < 0.1); i++) {
    const d = Math.sign(x - p(g).x);
    go(g, d, () => p(g).grounded && (x - p(g).x) * d < 0.05);
    tick(g, 0.1);
  }
  expect(Math.abs(p(g).x - x)).toBeLessThan(0.12);
};
const climb = (g: Game, dir: 1 | -1) => {
  expect(g.upDown(dir)).toBe(true);
  tick(g, 1.3);
};
/** The main puzzle up to the raft standing at the near bank with the basket on it. */
function loaded(): Game {
  const g = new Game(L);
  Object.assign(g.state.reel, { teeth: 2, anim: 2, hooked: true });
  put(g, L.reel!.check.x, 2);
  expect(g.interact()).toBe(true);
  g.state.reel.hooked = false;
  expect(g.state.ferry.basket).toBe('raft');
  return g;
}
/** …and over on the right bank with it, not yet handed over. */
function across(): Game {
  const g = loaded();
  put(g, g.state.ferry.raftX, 2);
  expect(g.interact()).toBe(true);
  tick(g, 3.5);
  expect(go(g, 1, () => p(g).x > 2)).toBe(true);
  return g;
}

describe('ferry track walk', () => {
  it('is out of reach before the first crossing: the left ladder is rolled up', () => {
    const g = new Game(L);
    put(g, down.x, down.bottom);
    expect(g.upDown(1)).toBe(false);
    expect(g.interactions().some((i) => i.id === 'ladder')).toBe(false);
    for (const b of roof) for (const top of [0, 2]) expect(b.top - top).toBeGreaterThan(0.63);
  });

  it('goes both ways over the river with small hops, the ladder let down in between', () => {
    const g = across();
    expect(go(g, 1, () => p(g).x > up.x - 0.05)).toBe(true);
    climb(g, 1);
    expect(g.region()).toBe('roof');
    expect(guidance(g).title).toContain('軌道步道');
    reach(g, down.x);
    expect(p(g).y).toBe(down.top);
    expect(g.upDown(-1)).toBe(false);
    expect(g.interact()).toBe(true);
    climb(g, -1);
    expect(g.region()).toBe('left');
    climb(g, 1);
    reach(g, up.x);
    climb(g, -1);
    expect(g.region()).toBe('right');
  });

  it('carries no basket: handing over still takes the raft, wherever it was left', () => {
    const g = across();
    g.state.toggles.trackLadder = true;
    put(g, down.x, 2);
    put(g, L.ferry!.bell.x, 2);
    expect(g.interact()).toBe(true);
    tick(g, 3.5);
    expect(go(g, -1, () => p(g).x < down.x)).toBe(true);
    climb(g, 1);
    reach(g, up.x);
    climb(g, -1);
    put(g, 3.0, 2);
    expect(toggleReady(g, g.toggle('handover')!)).toBe(false);
    expect(g.interact()).toBe(false);
    // The far bell calls it, basket and all.
    put(g, L.ferry!.bellFar.x, 2);
    expect(g.interact()).toBe(true);
    tick(g, 3.5);
    put(g, 3.0, 2);
    expect(g.interact()).toBe(true);
    expect(g.state.won).toBe(true);
  });

  it('F hands the basket over rather than climbing, where both are in reach', () => {
    const g = across();
    put(g, 2.55, 2);
    expect(g.focus?.toggle).toBe('handover');
    expect(g.upDown(1)).toBe(true);
  });

  it('falling off it anywhere leaves a way on: a bank, the raft, or the river with its ladder', () => {
    for (const raft of ['near', 'far'])
      for (const b of roof)
        for (const [x, move] of [[b.minX + 0.05, -1], [b.maxX - 0.05, 1]])
          for (const jump of [false, true]) {
            const g = raft === 'far' ? across() : loaded();
            put(g, x, b.top);
            g.update(DT, { move, jump });
            for (let t = 0; t < 4; t += DT) g.update(DT, { move: t < 0.35 ? move : 0, jump: false });
            expect(p(g).grounded).toBe(true);
            expect(['roof', 'left', 'right', 'raft', 'water']).toContain(g.region());
            if (g.region() === 'water') expect(go(g, -1, () => g.region() === 'left')).toBe(true);
          }
  });

  it('refuses the ladder while the body line is hooked, like every ladder up there', () => {
    const g = across();
    g.state.toggles.trackLadder = true;
    put(g, down.x, 2);
    g.state.reel.hooked = true;
    expect(g.upDown(1)).toBe(false);
  });

  it('its find sits by the parked cart at the far end, and the ladder stays clear of the other things', () => {
    const g = across();
    put(g, up.x, up.top);
    expect(go(g, -1, () => p(g).x < -4.5)).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.hasFound('ferry-track-note')).toBe(true);
    // Where 04 lets you out (−3) and on the pad, F keeps doing what it did.
    const F = L.ferry!;
    expect(down.x + down.reach).toBeLessThan(F.bell.x - F.bell.radius + 0.02);
    const ripple = g.toggle('ripple')!;
    expect(down.x - down.reach).toBeGreaterThanOrEqual(ripple.spot.x + ripple.spot.radius - 1e-9);
  });

  it('is kept in a checkpoint, and open from the start on a mended level', () => {
    const g = across();
    g.state.toggles.trackLadder = true;
    tick(g, 1);
    const h = new Game(L);
    restore(h, capture(g)!);
    expect(h.state.toggles.trackLadder).toBe(true);
    const r = new Game(L);
    applyRepaired(r);
    expect(r.state.toggles).toMatchObject({ trackLadder: true, trackNote: false });
    put(r, -3, 2);
    climb(r, 1);
    reach(r, up.x);
    climb(r, -1);
    expect(r.region()).toBe('right');
  });
});
