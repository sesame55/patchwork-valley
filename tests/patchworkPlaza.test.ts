import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { patchworkPlaza as L } from '../src/level/patchworkPlaza';

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
function walkUntil(g: Game, move: number, done: () => boolean, max = 15) {
  for (let t = 0; t < max && !done(); t += DT) g.update(DT, { move, jump: false });
  tick(g, 0.2);
  return done();
}
const p = (g: Game) => g.state.player;
const spot = (id: string) => L.toggles!.find((t) => t.id === id)!.spot;
const goTo = (g: Game, x: number, region: string) =>
  walkUntil(g, Math.sign(x - p(g).x) || 1, () => g.region() === region && Math.abs(p(g).x - x) < 0.15);

function bridgeUp(g: Game) {
  g.thread('upper');
  g.adjustTension(0.2);
  g.adjustTension(0.2);
  tick(g, 1);
  expect(g.passable).toBe(true);
}
/** From the station, over the bridge onto the safe deck. */
function toSafe(g: Game) {
  bridgeUp(g);
  expect(walkUntil(g, 1, () => g.region() === 'safe' && p(g).x > 0.9)).toBe(true);
}
/** Latch the rack and flip the cover from the safe deck. */
function sectionA(g: Game) {
  toSafe(g);
  expect(goTo(g, L.rack!.check.x, 'safe')).toBe(true);
  expect(g.interact()).toBe(true);
  expect(g.state.latched).toBe(true);
  expect(goTo(g, 2.35, 'safe')).toBe(true);
  expect(g.interact()).toBe(true);
  expect(g.state.flipped).toBe(true);
}
/** Drop off the deck's left edge and climb the stairs back to the station. */
function backToStation(g: Game) {
  g.cut();
  walkUntil(g, -1, () => g.region() === 'station', 20);
  expect(g.region()).toBe('station');
}
function layBoard(g: Game) {
  g.thread('lower');
  tick(g, 1);
  expect(goTo(g, spot('board').x, 'yard')).toBe(true);
  expect(g.interact()).toBe(true);
  expect(g.state.toggles.board).toBe(true);
}
function lightStation(g: Game) {
  expect(goTo(g, spot('station').x, 'dock')).toBe(true);
  expect(g.interact()).toBe(true);
}

describe('百衲布廣場 · layout', () => {
  it('stairs walkable; the trench can be climbed out of only to the left', () => {
    const g = new Game(L);
    expect(walkUntil(g, 1, () => g.region() === 'low')).toBe(true);
    expect(walkUntil(g, 1, () => g.region() === 'trench' && p(g).x > 1.5)).toBe(true);
    for (let i = 0; i < 4; i++) {
      tick(g, 0.02, { move: 1, jump: true });
      tick(g, 0.8, { move: 1, jump: false });
    }
    expect(p(g).x).toBeLessThan(2.0);
    expect(walkUntil(g, -1, () => g.region() === 'station', 20)).toBe(true);
  });

  it('the laid board joins the low floor and the yard', () => {
    const g = new Game(L);
    g.state.toggles.board = true;
    expect(walkUntil(g, 1, () => g.region() === 'yard')).toBe(true);
  });

  it('the low eyelet stays hidden until the plaza cloth is flipped', () => {
    const g = new Game(L);
    expect(g.thread('lower')).toBe(false);
    expect(g.state.notice).toContain('廣場掛布');
  });
});

describe('百衲布廣場 · two orders, one delivery', () => {
  it('board first, then the station: the cart runs once and the basket is received', () => {
    const g = new Game(L);
    sectionA(g);
    backToStation(g);
    layBoard(g);
    expect(g.state.cartStarted).toBe(false);
    // Over the board, up the stairs, back over the bridge to the dock.
    expect(walkUntil(g, -1, () => g.region() === 'station', 20)).toBe(true);
    g.cut();
    tick(g, 0.5);
    toSafe(g);
    // Receiving too early explains what is missing.
    expect(goTo(g, spot('receive').x, 'dock')).toBe(true);
    expect(g.interact()).toBe(false);
    lightStation(g);
    tick(g, DT); // Delivery starts on the next simulation step.
    expect(g.state.cartStarted).toBe(true);
    tick(g, L.delivery!.cartSeconds + L.delivery!.liftSeconds + 0.5);
    expect(g.state.delivered).toBe(true);
    expect(goTo(g, spot('receive').x, 'dock')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.won).toBe(true);
  });

  it('station first: the lamp lights, the cart waits for the track, then sets off', () => {
    const g = new Game(L);
    sectionA(g);
    lightStation(g);
    expect(g.state.cartStarted).toBe(false);
    expect(g.state.notice).toContain('承托板');
    expect(guidance(g).title).toContain('軌道');
    backToStation(g);
    layBoard(g);
    tick(g, 0.1);
    expect(g.state.cartStarted).toBe(true);
  });

  it('re-threading, cutting or falling during the run never restarts or stops the cart', () => {
    const g = new Game(L);
    Object.assign(g.state, { latched: true, flipped: true });
    g.state.toggles.board = true;
    g.state.toggles.station = true;
    tick(g, 0.1);
    expect(g.state.cartStarted).toBe(true);
    tick(g, 1);
    const at = g.state.cart;
    g.thread('upper');
    g.cut();
    g.thread('lower');
    tick(g, 0.5);
    expect(g.state.cart).toBeGreaterThan(at);
    tick(g, 6);
    expect(g.state.delivered).toBe(true);
    expect(g.state.cart).toBe(1);
  });

  it('R puts everything back, the cart included', () => {
    const g = new Game(L);
    Object.assign(g.state, { latched: true, flipped: true, cartStarted: true, cart: 0.5 });
    g.state.toggles.board = true;
    g.reset();
    expect(g.state.cartStarted).toBe(false);
    expect(g.state.cart).toBe(0);
    expect(g.state.toggles.board).toBe(false);
    expect(g.deliveryMissing().length).toBe(4);
  });

  it('the old ticket is optional and does not start the cart', () => {
    const g = new Game(L);
    Object.assign(g.state, { flipped: true, flap: 1 });
    g.thread('lower');
    tick(g, 1);
    expect(goTo(g, spot('ticket').x, 'yard')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.ticket).toBe(true);
    tick(g, 0.2);
    expect(g.state.cartStarted).toBe(false);
  });
});
