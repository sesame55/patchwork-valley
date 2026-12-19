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

  it('loose bridge is visibly lower and not walkable; taut bridge holds', () => {
    const g = new Game(L);
    g.thread('upper');
    tick(g, 1);
    expect(g.walkable).toBe(false);
    const looseMid = heightAtX(g.shape, 0)!;
    tighten(g);
    tick(g, 1);
    expect(g.state.tension).toBeGreaterThanOrEqual(STIFF);
    expect(g.walkable).toBe(true);
    const tautMid = g.clothHeight(0)!;
    expect(tautMid - looseMid).toBeGreaterThan(0.3);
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
    g.state.flipped = true;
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
  it('falls through a loose bridge into the valley and can recover', () => {
    const g = new Game(L);
    g.thread('upper');
    tighten(g);
    tick(g, 1);
    expect(walkUntil(g, 1, () => g.state.player.x > -0.2)).toBe(true);
    g.adjustTension(-0.2);
    tick(g, 1.5);
    expect(g.region()).toBe('valley');
    // From the valley the flap can be lifted from below; then the ramp leads home.
    expect(walkUntil(g, 1, () => g.canFlip())).toBe(true);
    expect(g.flip()).toBe(true);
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
