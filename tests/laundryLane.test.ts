import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { applyRepaired } from '../src/game/save';
import { guidance } from '../src/game/guide';
import { laundryLane as L } from '../src/level/laundryLane';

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
/** Walk toward x until standing within 0.15 of it in the given region. */
const goTo = (g: Game, x: number, region: string) =>
  walkUntil(g, Math.sign(x - p(g).x) || 1, () => g.region() === region && Math.abs(p(g).x - x) < 0.15);

function toRack(g: Game) {
  expect(walkUntil(g, 1, () => g.region() === 'rack' && p(g).x > -3.0)).toBe(true);
}
function bridgeUp(g: Game) {
  g.thread('upper');
  g.adjustTension(0.2);
  g.adjustTension(0.2);
  tick(g, 1);
  expect(g.passable).toBe(true);
}
/** From the rack, cloth untied: down the stairs for the clip template and back (H01 §18.69). */
function fetchTemplate(g: Game) {
  expect(goTo(g, spot('template').x, 'pit')).toBe(true);
  expect(g.interact()).toBe(true);
  expect(walkUntil(g, -1, () => g.region() === 'rack')).toBe(true);
}
function rampDown(g: Game) {
  g.thread('lower');
  tick(g, 1);
  expect(g.walkable).toBe(true);
}

describe('雙層曬布巷 · layout', () => {
  it('every stair step is low enough to walk, both ways', () => {
    const stairs = L.solids.filter((b) => b.region === 'stairs');
    const tops = [2.3, ...stairs.map((b) => b.top), 0.42];
    for (let i = 1; i < tops.length; i++) expect(tops[i - 1] - tops[i]).toBeLessThan(0.25);
  });

  it('spawn → rack → down the stairs into the pit → back up to the rack, no cloth needed', () => {
    const g = new Game(L);
    toRack(g);
    expect(walkUntil(g, 1, () => g.region() === 'pit')).toBe(true);
    expect(walkUntil(g, -1, () => g.region() === 'rack')).toBe(true);
  });

  it('the pit wall and the guardrail cannot be jumped', () => {
    const g = new Game(L);
    toRack(g);
    walkUntil(g, 1, () => g.region() === 'pit' && p(g).x > 1.2);
    for (let i = 0; i < 4; i++) {
      tick(g, 0.02, { move: 1, jump: true });
      tick(g, 0.8, { move: 1, jump: false });
    }
    expect(g.region()).toBe('pit');
    expect(p(g).x).toBeLessThan(1.6);

    const h = new Game(L);
    toRack(h);
    rampDown(h);
    expect(goTo(h, 3.0, 'low')).toBe(true);
    for (let i = 0; i < 4; i++) {
      tick(h, 0.02, { move: 1, jump: true });
      tick(h, 0.8, { move: 1, jump: false });
    }
    expect(p(h).x).toBeLessThan(3.3);
  });

  it('dropping off the high deck’s left edge lands in the pit, not past the low gates', () => {
    const g = new Game(L);
    toRack(g);
    bridgeUp(g);
    expect(walkUntil(g, 1, () => g.region() === 'high' && p(g).x > 1.5)).toBe(true);
    g.cut();
    walkUntil(g, -1, () => g.region() === 'pit' || g.region() === 'stairs', 6);
    expect(['pit', 'stairs']).toContain(g.region());
  });
});

describe('雙層曬布巷 · two orders', () => {
  it('high first: clip the sheet, back over the bridge, re-thread low, lay the pad, exit', () => {
    const g = new Game(L);
    toRack(g);
    expect(guidance(g)).toMatchObject({ step: 2, title: '撿起布夾樣板' });
    fetchTemplate(g);
    expect(guidance(g).step).toBe(3);
    bridgeUp(g);
    expect(walkUntil(g, 1, () => g.region() === 'high' && p(g).x > 1.5)).toBe(true);
    expect(goTo(g, spot('sheet').x, 'high')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.sheet).toBe(true);
    expect(g.state.unlocked).toBe(false);
    expect(walkUntil(g, -1, () => g.region() === 'rack')).toBe(true);
    rampDown(g);
    expect(goTo(g, spot('pad').x, 'low')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.unlocked).toBe(true);
    expect(walkUntil(g, 1, () => g.state.won)).toBe(true);
  });

  it('low first: the pad stays laid while the player goes up for the sheet', () => {
    const g = new Game(L);
    toRack(g);
    rampDown(g);
    expect(goTo(g, spot('pad').x, 'low')).toBe(true);
    expect(g.interact()).toBe(true);
    // The sheet still blocks the way to the exit.
    walkUntil(g, 1, () => p(g).x > 5.0, 4);
    expect(p(g).x).toBeLessThan(4.6);
    expect(guidance(g).title).toContain('床單');
    // As the goal says: untie, walk off the low floor's left edge to the template, up the stairs.
    expect(guidance(g).text).toContain('按 X');
    g.cut();
    tick(g, 0.5);
    fetchTemplate(g);
    expect(guidance(g).title).toBe('改接高處上扣眼');
    bridgeUp(g);
    expect(g.state.toggles.pad).toBe(true);
    expect(walkUntil(g, 1, () => g.region() === 'high' && p(g).x > 1.5)).toBe(true);
    expect(goTo(g, spot('sheet').x, 'high')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.unlocked).toBe(true);
    expect(walkUntil(g, -1, () => g.region() === 'rack')).toBe(true);
    rampDown(g);
    expect(walkUntil(g, 1, () => g.state.won)).toBe(true);
  });
});

describe('雙層曬布巷 · the clip template (H01 §18.69)', () => {
  it('the clip refuses without it, and every way across leads down to it with X', () => {
    const g = new Game(L);
    toRack(g);
    bridgeUp(g);
    walkUntil(g, 1, () => p(g).x > 0);
    expect(guidance(g).title).toBe('撿起布夾樣板');
    expect(walkUntil(g, 1, () => g.region() === 'high' && p(g).x > 1.5)).toBe(true);
    expect(goTo(g, spot('sheet').x, 'high')).toBe(true);
    expect(guidance(g).hint).toBe('還缺布夾樣板');
    expect(g.interact()).toBe(false);
    expect(g.state.notice).toContain('下方調整區');
    expect(g.state.toggles.sheet).toBe(false);
    expect(guidance(g).text).toContain('左緣往下跳');
    g.cut();
    walkUntil(g, -1, () => g.region() === 'pit' || g.region() === 'stairs', 8);
    fetchTemplate(g);

    const h = new Game(L);
    toRack(h);
    bridgeUp(h);
    walkUntil(h, 1, () => p(h).x > 0);
    h.cut();
    tick(h, 1);
    expect(h.region()).toBe('pit');
  });

  it('a mended lane has it in the bag already: the empty seat can be done at once', () => {
    const g = new Game(L);
    applyRepaired(g);
    expect(g.state.toggles).toMatchObject({ sheet: true, template: true, seat: false });
  });
});

describe('雙層曬布巷 · side job and recovery', () => {
  it('the empty clip seat names the missing template; with it the seat is fixed', () => {
    const g = new Game(L);
    toRack(g);
    bridgeUp(g);
    walkUntil(g, 1, () => g.region() === 'high' && p(g).x > 1.5);
    expect(goTo(g, spot('seat').x, 'high')).toBe(true);
    expect(g.interact()).toBe(false);
    expect(g.state.notice).toContain('樣板');
    // Drop into the pit, pick up the template, climb back, cross again.
    g.cut();
    walkUntil(g, -1, () => g.region() === 'pit' || g.region() === 'stairs', 8);
    expect(goTo(g, spot('template').x, 'pit')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(walkUntil(g, -1, () => g.region() === 'rack')).toBe(true);
    bridgeUp(g);
    walkUntil(g, 1, () => g.region() === 'high' && p(g).x > 1.5);
    expect(goTo(g, spot('seat').x, 'high')).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.seat).toBe(true);
    expect(g.state.unlocked).toBe(false); // optional: does not open the exit
  });

  it('R resets both jobs; the low eyelet is usable without any cover', () => {
    const g = new Game(L);
    expect(g.lowerOpen).toBe(true);
    expect(g.thread('lower')).toBe(true);
    g.state.toggles.sheet = true;
    g.state.toggles.pad = true;
    g.reset();
    expect(g.state.toggles.sheet).toBe(false);
    expect(g.state.toggles.pad).toBe(false);
    expect(g.missing().map((t) => t.id)).toEqual(['sheet', 'pad']);
  });
});
