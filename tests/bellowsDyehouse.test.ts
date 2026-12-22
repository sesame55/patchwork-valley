import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { lineLength, lineSnag } from '../src/game/reel';
import { bellowsDyehouse as L } from '../src/level/bellowsDyehouse';

/*
 * 風箱染坊 (H01 §11). Written without running (the user has another AI run verification);
 * walk targets follow src/level/bellowsDyehouse.ts, so check those first if one fails.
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
const R = L.reel!;
const TOP = 2.5;
const padX = (R.pad.minX + R.pad.maxX) / 2;

function walkTo(g: Game, x: number, tol = 0.12) {
  const dir = p(g).x < x ? 1 : -1;
  expect(walkUntil(g, dir, () => Math.abs(p(g).x - x) < tol || (dir > 0 ? p(g).x > x : p(g).x < x))).toBe(true);
}
const onLedge = (g: Game) => g.region() === 'left' && p(g).y > TOP - 0.05;
const onLow = (g: Game) => g.region() === 'left' && p(g).y < 1.5 && p(g).grounded;

/** Low platform → walk right into the rim ladder → up on the ledge. */
function climbLedge(g: Game) {
  expect(walkUntil(g, 1, () => g.state.climb !== null, 6)).toBe(true);
  tick(g, 1.5);
  expect(onLedge(g)).toBe(true);
}

function bridgeAndBaffle(g: Game) {
  g.thread('upper');
  g.adjustTension(0.2);
  g.adjustTension(0.2);
  tick(g, 1);
  climbLedge(g);
  expect(walkUntil(g, 1, () => g.region() === 'right' && p(g).x > 3.2)).toBe(true);
  walkTo(g, L.toggles!.find((t) => t.id === 'baffle')!.spot.x);
  expect(g.interact()).toBe(true);
  expect(g.state.toggles.baffle).toBe(true);
  // Back over the bridge and down off the ledge's left edge.
  expect(walkUntil(g, -1, () => onLow(g), 14)).toBe(true);
}

function hookAndWrap(g: Game) {
  walkTo(g, R.handle.x);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.hooked).toBe(true);
  walkTo(g, R.post!.spot.x);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.wrapped).toBe(true);
  expect(g.state.notice).toContain('缸沿');
}

/** Wrapped line → ledge → two teeth from the pad → latched. */
function pullAndLatch(g: Game) {
  climbLedge(g);
  expect(g.state.reel.hooked).toBe(true); // this ladder keeps the line
  walkTo(g, padX);
  expect(lineSnag(g)).toBe(null);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  walkTo(g, R.check.x, 0.08);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.latched).toBe(true);
}

describe('風箱染坊 · guide post and line blocks', () => {
  it('the post is hidden until the baffle lever is pulled', () => {
    const g = new Game(L);
    walkTo(g, R.handle.x);
    g.interact();
    walkTo(g, R.post!.spot.x);
    expect(g.interact()).toBe(false);
    expect(g.state.reel.wrapped).toBe(false);
  });

  it('before the baffle: the scrape points at the baffle lever, not the hidden post', () => {
    const g = new Game(L);
    walkTo(g, R.handle.x);
    g.interact();
    climbLedge(g);
    walkTo(g, padX);
    expect(lineSnag(g)?.name).toBe('缸沿');
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.state.reel.teeth).toBe(0);
    // The E message and the goal panel give the same advice: wind back, bridge over, pull the lever.
    expect(g.state.notice).toContain('擋板');
    expect(g.state.notice).not.toContain('導柱旁按 F');
    const gd = guidance(g);
    expect(gd.title).toBe('缸沿擋住了身線');
    expect(gd.text).toContain('按 X 收回身線');
    // Off the rim but still hooked: still asked to wind the line back first.
    expect(walkUntil(g, -1, () => onLow(g), 6)).toBe(true);
    expect(guidance(g).title).toBe('先收回身線');
  });

  it('after the baffle: the scrape points at the guide post', () => {
    const g = new Game(L);
    bridgeAndBaffle(g);
    walkTo(g, R.handle.x);
    g.interact();
    climbLedge(g);
    walkTo(g, padX);
    expect(lineSnag(g)?.name).toBe('缸沿');
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.state.notice).toContain('導柱旁按 F');
    const gd = guidance(g);
    expect(gd.title).toBe('線擦到缸沿');
    expect(gd.text).toContain('導柱旁按 F');
  });

  it('wrapped over the post the line runs clear and stays under 3.6 on the pad', () => {
    const g = new Game(L);
    bridgeAndBaffle(g);
    hookAndWrap(g);
    climbLedge(g);
    walkTo(g, R.pad.maxX - 0.05);
    expect(lineSnag(g)).toBe(null);
    expect(lineLength(g)).toBeLessThan(R.maxLength);
    // Unwrap at the post again: the straight line from there is clear.
    expect(walkUntil(g, -1, () => onLow(g), 6)).toBe(true);
    walkTo(g, R.post!.spot.x);
    expect(g.interact()).toBe(true);
    expect(g.state.reel.wrapped).toBe(false);
  });
});

describe('風箱染坊 · bellows', () => {
  it('stamp only at tooth 1; unlatched X lets the bellows fall back', () => {
    const g = new Game(L);
    bridgeAndBaffle(g);
    hookAndWrap(g);
    climbLedge(g);
    walkTo(g, padX);
    g.adjustTension(0.2);
    tick(g, 0.6);
    walkTo(g, L.toggles!.find((t) => t.id === 'stamp')!.spot.x, 0.06);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.stamp).toBe(true);
    expect(g.cut()).toBe(true);
    expect(g.state.reel.teeth).toBe(0);
    expect(g.state.reel.wrapped).toBe(false);
  });

  it('the lining stays stuck until latched, then flips; Q is refused while latched', () => {
    const g = new Game(L);
    bridgeAndBaffle(g);
    // Not latched yet: cross and try the lining.
    climbLedge(g);
    expect(walkUntil(g, 1, () => g.region() === 'right' && p(g).x > 2.3)).toBe(true);
    walkTo(g, 2.5);
    expect(g.interact()).toBe(false);
    expect(g.state.flipped).toBe(false);

    const h = new Game(L);
    bridgeAndBaffle(h);
    hookAndWrap(h);
    pullAndLatch(h);
    walkTo(h, padX);
    expect(h.adjustTension(-0.2)).toBe(false);
    expect(h.cut()).toBe(true);
    expect(h.state.reel.teeth).toBe(2); // latched: stays
    expect(h.state.anchor).toBe('upper'); // X only wound the line back, the bridge stays
    expect(walkUntil(h, 1, () => h.region() === 'right' && p(h).x > 2.3)).toBe(true);
    walkTo(h, 2.5);
    expect(h.interact()).toBe(true);
    expect(h.state.flipped).toBe(true);
  });
});

describe('風箱染坊 · full route', () => {
  it('bridge, baffle, wrap, pull, latch, flip, ramp, send the basket', () => {
    const g = new Game(L);
    bridgeAndBaffle(g);
    hookAndWrap(g);
    pullAndLatch(g);
    g.cut();
    expect(walkUntil(g, 1, () => g.region() === 'right' && p(g).x > 2.3)).toBe(true);
    walkTo(g, 2.5);
    expect(g.interact()).toBe(true);
    tick(g, 0.6); // the cover has to swing clear of the low eyelet first
    expect(g.thread('lower')).toBe(true);
    tick(g, 1.5);
    // Down into the vat, back up the ramp (or the vat ladder) to the ledge.
    expect(walkUntil(g, -1, () => onLedge(g) && p(g).x < -2.15, 16)).toBe(true);
    walkTo(g, L.toggles!.find((t) => t.id === 'send')!.spot.x, 0.1);
    expect(g.interact()).toBe(true);
    expect(g.state.won).toBe(true);
  });

  it('the basket cannot be sent before the ramp', () => {
    const g = new Game(L);
    climbLedge(g);
    walkTo(g, L.toggles!.find((t) => t.id === 'send')!.spot.x, 0.1);
    expect(g.interact()).toBe(false);
    expect(g.state.won).toBe(false);
  });

  it('falling into the vat: the vat ladder climbs back to the rim ledge', () => {
    const g = new Game(L);
    climbLedge(g);
    expect(walkUntil(g, 1, () => g.region() === 'valley' && p(g).grounded, 6)).toBe(true);
    expect(walkUntil(g, -1, () => g.state.climb !== null, 6)).toBe(true);
    tick(g, 1.5);
    expect(onLedge(g)).toBe(true);
  });

  it('R clears the line, wrap and latch', () => {
    const g = new Game(L);
    bridgeAndBaffle(g);
    hookAndWrap(g);
    g.reset();
    expect(g.state.reel).toMatchObject({ hooked: false, wrapped: false, teeth: 0, latched: false });
    expect(g.state.toggles.baffle).toBeFalsy();
  });
});
