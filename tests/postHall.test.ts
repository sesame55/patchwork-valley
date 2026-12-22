import { describe, expect, it } from 'vitest';
import { Game, LAYER_SECONDS, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { applyRepaired, capture, restore } from '../src/game/save';
import { invertedPost as L } from '../src/level/invertedPost';

/* H01 §18.51: level 7's sorting hall, stairs behind the post office between its two floors. */

const DT = 1 / 120;
const tick = (g: Game, s: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
const p = (g: Game) => g.state.player;
const put = (g: Game, x: number, y: number) => {
  Object.assign(p(g), { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
};
/** Walk (no jumps) until `x`. */
const walk = (g: Game, x: number) => {
  const d = Math.sign(x - p(g).x);
  for (let t = 0; t < 12 && (x - p(g).x) * d > 0.04; t += DT) g.update(DT, { move: d, jump: false });
  expect(Math.abs(p(g).x - x)).toBeLessThan(0.1);
};
const B = L.backLayer!;
const [door] = B.portals!;
const step = (g: Game, dir: 1 | -1) => {
  expect(g.upDown(dir)).toBe(true);
  tick(g, LAYER_SECONDS + 0.05);
};
const TOP = door.y;
const FLOOR = B.portal.y;

describe('sorting hall', () => {
  it('shows from the lower floor at once, but its upper door only opens from the platform', () => {
    const g = new Game(L);
    put(g, B.portal.x, FLOOR);
    expect(g.focus?.id).toBe('layer');
    step(g, 1);
    expect(guidance(g).title).toContain('分信間');
    walk(g, door.x);
    expect(p(g).y).toBe(TOP);
    expect(g.upDown(-1)).toBe(false);
    expect(g.state.notice).toContain('右平台那一側');
    expect(g.interactions().some((i) => i.toggle === 'hallDoor')).toBe(false);
    expect(g.state.layer).toBe(1);
  });

  it('once unbolted it joins the two floors, walking both ways', () => {
    const g = new Game(L);
    put(g, door.x, TOP);
    expect(g.upDown(1)).toBe(false);
    expect(g.focus?.toggle).toBe('hallDoor');
    expect(g.interact()).toBe(true);
    step(g, 1);
    walk(g, B.portal.x);
    expect(p(g).y).toBe(FLOOR);
    step(g, -1);
    expect(g.region()).toBe('valley');
    step(g, 1);
    walk(g, door.x);
    step(g, -1);
    expect(g.region()).toBe('right');
  });

  it('keeps clear of the pads, the handle, the tray and the gate', () => {
    const R = L.reel!;
    expect(B.portal.x - B.portal.reach).toBeGreaterThan(R.padBack!.maxX);
    expect(B.portal.x + B.portal.reach).toBeLessThan(R.handle.x - R.handle.radius);
    expect(door.x - door.reach).toBeGreaterThan(L.sorter!.tray.x + L.sorter!.tray.radius);
    const letter = L.toggles!.find((t) => t.id === 'chuteLetter')!.spot;
    expect(door.x + door.reach).toBeLessThan(letter.x - letter.radius);
    // Out on the lower floor, still left of the shut crooked-window door.
    expect(B.portal.x).toBeLessThan(L.exit.gate!.minX);
  });

  it('does not lift the rack: its latch still wants the taut bridge', () => {
    const g = new Game(L);
    g.state.toggles.hallDoor = true;
    put(g, L.rack!.check.x, TOP);
    expect(g.interact()).toBe(false);
    expect(g.state.latched).toBe(false);
  });

  it('refuses while the body line is hooked, and its own things stay in there', () => {
    const g = new Game(L);
    put(g, B.portal.x, FLOOR);
    g.state.reel.hooked = true;
    expect(g.upDown(1)).toBe(false);
    expect(g.state.notice).toContain('身線');
    g.state.reel.hooked = false;
    put(g, -1.6, FLOOR);
    expect(g.interactions().some((i) => i.toggle === 'slotTag')).toBe(false);
    g.state.layer = 1;
    expect(g.interact()).toBe(true);
    expect(g.hasFound('post-slot-tag')).toBe(true);
    // The bridge is out of reach from in there.
    expect(g.thread('upper')).toBe(false);
  });

  it('solves the level by the stairs after one trip over the bridge', () => {
    const g = new Game(L);
    const R = L.reel!;
    g.thread('upper');
    for (let i = 0; i < 4; i++) g.adjustTension(0.2);
    tick(g, 2);
    walk(g, L.rack!.check.x);
    expect(g.interact()).toBe(true);
    walk(g, door.x);
    expect(g.interact()).toBe(true);
    expect(guidance(g).text).toContain('分信間');
    step(g, 1);
    walk(g, B.portal.x);
    step(g, -1);
    walk(g, R.handle.x);
    expect(g.interact()).toBe(true);
    walk(g, 2.6);
    g.adjustTension(0.2);
    tick(g, 1);
    walk(g, R.check.x);
    expect(g.interact()).toBe(true);
    expect(guidance(g).text).toContain('分信間');
    g.cut();
    walk(g, B.portal.x);
    step(g, 1);
    walk(g, door.x);
    step(g, -1);
    walk(g, L.sorter!.tray.x);
    expect(g.interact()).toBe(true);
    // The basket goes on its way while you take the stairs.
    walk(g, door.x);
    step(g, 1);
    walk(g, B.portal.x);
    step(g, -1);
    tick(g, 3);
    expect(g.state.unlocked).toBe(true);
    walk(g, 5.0);
    tick(g, 0.5, { move: 1, jump: false });
    expect(g.state.won).toBe(true);
  });

  it('is kept in a checkpoint, and open from the start on a mended level', () => {
    const g = new Game(L);
    g.state.toggles.hallDoor = true;
    tick(g, 1);
    const h = new Game(L);
    restore(h, capture(g)!);
    expect(h.state.toggles.hallDoor).toBe(true);
    const r = new Game(L);
    applyRepaired(r);
    expect(r.state.toggles).toMatchObject({ hallDoor: true, slotTag: false });
  });
});
