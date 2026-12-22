import { describe, expect, it } from 'vitest';
import { STIFF, heightAtX, pointAt } from '../src/game/cloth';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { oldSheetValley as L } from '../src/level/oldSheetValley';

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };

function tick(g: Game, seconds: number, input: Input = idle) {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
}
/** Walk in a direction until a predicate holds (or time out). */
function walkUntil(g: Game, move: number, done: () => boolean, max = 12) {
  for (let t = 0; t < max && !done(); t += DT) g.update(DT, { move, jump: false });
  tick(g, 0.2);
  return done();
}
function tighten(g: Game, presses = 2) {
  for (let i = 0; i < presses; i++) g.adjustTension(0.2);
}

describe('cloth shape', () => {
  it('walkable height equals the rendered curve', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    const shape = g.shape;
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const p = pointAt(shape, u);
      expect(g.clothHeight(p.x)).toBeCloseTo(p.y, 6);
    }
  });

  it('slack bridge is visibly lower and cannot be crossed; taut bridge can', () => {
    const g = new Game(L);
    g.thread('upper');
    tick(g, 1);
    expect(g.walkable).toBe(true); // visible cloth always holds
    expect(g.slack).toBe(true);
    expect(g.passable).toBe(false);
    const looseMid = g.clothHeight(0)!;
    tighten(g);
    tick(g, 1);
    expect(g.state.tension).toBeGreaterThanOrEqual(STIFF);
    expect(g.passable).toBe(true);
    const tautMid = g.clothHeight(0)!;
    expect(tautMid - looseMid).toBeGreaterThan(0.3);
  });

  it('sag springs back with a small bounce, shared by mesh and collision', () => {
    const g = new Game(L);
    g.thread('upper');
    tick(g, 1);
    tighten(g);
    let lowest = Infinity;
    for (let i = 0; i < 120; i++) {
      g.update(DT, idle);
      lowest = Math.min(lowest, g.state.sag);
      const h = g.clothHeight(0.5);
      if (h !== null) expect(h).toBeCloseTo(heightAtX(g.shape, 0.5)!, 9);
    }
    const goal = g.state.sag;
    expect(lowest).toBeLessThan(goal - 0.01); // overshoot = visible bounce
  });

  it('no invisible bridge remains after cutting, switching or resetting', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    g.cut();
    expect(g.clothHeight(0)).toBeNull();
    tick(g, 1);
    expect(g.clothHeight(0)).toBeNull();
    g.thread('upper');
    tick(g, 1);
    g.reset();
    expect(g.clothHeight(0)).toBeNull();
  });

  it('back eyelet stays locked until the flap is flipped', () => {
    const g = new Game(L);
    expect(g.thread('lower')).toBe(false);
    expect(g.state.anchor).toBe('hang');
  });

  it('switching eyelets repeatedly keeps the surface on the curve', () => {
    const g = new Game(L);
    Object.assign(g.state, { flipped: true, flap: 1 });
    for (const a of ['upper', 'lower', 'upper', 'lower', 'upper'] as const) {
      g.thread(a);
      tick(g, 0.15);
      expect(g.clothHeight(0)).toBeNull(); // mid-transition: not walkable
      tick(g, 1);
      const x = 0.3;
      const h = g.clothHeight(x);
      if (h !== null) expect(h).toBeCloseTo(heightAtX(g.shape, x)!, 6);
    }
  });
});

describe('player', () => {
  it('loosening under the player never drops them through the cloth', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    expect(walkUntil(g, 1, () => g.state.player.x > 0.6)).toBe(true);
    g.adjustTension(-0.2);
    for (let i = 0; i < 240; i++) {
      g.update(DT, idle);
      const p = g.state.player;
      // Always on (or within a hair of) the visible cloth surface.
      expect(p.grounded).toBe(true);
      expect(p.y).toBeCloseTo(heightAtX(g.shape, p.x)!, 6);
    }
    // Slid toward the dip.
    expect(Math.abs(g.state.player.x)).toBeLessThan(0.6);
  });

  it('slack bridge traps the player in its dip; tightening frees them', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    walkUntil(g, 1, () => g.state.player.x > 0);
    g.adjustTension(-0.2);
    tick(g, 0.5);
    walkUntil(g, 1, () => false, 4);
    expect(g.region()).toBe('cloth');
    expect(g.state.player.x).toBeLessThan(2.05 - 0.5);
    walkUntil(g, -1, () => false, 4);
    expect(g.state.player.x).toBeGreaterThan(-2.055 + 0.5);
    g.adjustTension(0.2);
    tick(g, 1);
    expect(walkUntil(g, 1, () => g.region() === 'right')).toBe(true);
  });

  it('cutting drops into the valley, and the valley is recoverable', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    expect(walkUntil(g, 1, () => g.state.player.x > -0.2)).toBe(true);
    g.cut();
    tick(g, 1.5);
    expect(g.region()).toBe('valley');
    // From the valley the flap can be lifted from below; then the ramp leads home.
    expect(walkUntil(g, 1, () => g.canFlip())).toBe(true);
    expect(g.flip()).toBe(true);
    tick(g, 0.6); // the cover has to swing clear of the low eyelet first
    g.thread('lower');
    tick(g, 1);
    expect(walkUntil(g, 1, () => g.state.player.x > 1.6)).toBe(true);
    expect(walkUntil(g, -1, () => g.region() === 'left')).toBe(true);
  });

  it('the exit blocks the way until the latch is pulled', () => {
    const g = new Game(L);
    g.state.player.x = 4;
    walkUntil(g, 1, () => false, 3);
    expect(g.state.player.x).toBeLessThanOrEqual(L.exit.x - L.exit.halfWidth + 1e-6);
    expect(g.state.won).toBe(false);
  });
});

describe('full playthrough: bridge → flap → drop → ramp → exit', () => {
  it('completes the level', () => {
    const g = new Game(L);
    const p = () => g.state.player;
    expect(guidance(g).step).toBe(1);

    // 1. Thread the upper eyelet and pull it taut.
    expect(g.thread('upper')).toBe(true);
    tighten(g);
    tick(g, 1);
    expect(g.walkable).toBe(true);
    expect(walkUntil(g, 1, () => g.region() === 'right' && p().x > 2.4)).toBe(true);
    expect(g.state.visitedRight).toBe(true);

    // 2. Flip the flap from the bank above.
    expect(g.canFlip()).toBe(true);
    expect(g.flip()).toBe(true);
    expect(guidance(g).step).toBe(3);

    // 3. Cut the thread, drop into the valley, touch the latch.
    expect(g.cut()).toBe(true);
    tick(g, 1);
    expect(walkUntil(g, -1, () => g.region() === 'valley')).toBe(true);
    expect(walkUntil(g, -1, () => g.state.unlocked)).toBe(true);
    expect(guidance(g).step).toBe(4);

    // 4. Re-stitch to the back eyelet and climb the ramp to the left bank.
    expect(g.thread('lower')).toBe(true);
    tick(g, 1);
    expect(walkUntil(g, 1, () => p().x > 1.6)).toBe(true);
    expect(walkUntil(g, -1, () => g.region() === 'left')).toBe(true);
    expect(guidance(g).step).toBe(5);

    // 5. Bridge again and leave through the exit.
    expect(g.thread('upper')).toBe(true);
    tick(g, 1);
    expect(g.walkable).toBe(true);
    expect(walkUntil(g, 1, () => g.state.won)).toBe(true);
    expect(guidance(g).step).toBe(6);
  });
});
