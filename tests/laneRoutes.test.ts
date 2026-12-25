import { describe, expect, it } from 'vitest';
import { Game, LAYER_SECONDS, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { applyRepaired, capture, restore } from '../src/game/save';
import { laundryLane as L } from '../src/level/laundryLane';

/* H01 §18.49: level 3's roof and alley, two side routes that make the lane a loop. */

const DT = 1 / 120;
const tick = (g: Game, s: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
const p = (g: Game) => g.state.player;
const put = (g: Game, x: number, y: number) => {
  Object.assign(p(g), { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
};
/** Hold a direction (hopping at ledges when `hop`) until `done`. */
function go(g: Game, move: number, done: () => boolean, hop = false, max = 12): boolean {
  let still = 0;
  for (let t = 0; t < max && !done(); t += DT) {
    const edge = hop && p(g).grounded && !g.surfacesAt(p(g).x + move * 0.12).some((h) => Math.abs(h - p(g).y) < 0.25);
    g.update(DT, { move, jump: edge });
    still = Math.abs(p(g).vx) < 0.02 ? still + DT : 0;
  }
  return done();
}
const BL = L.backLayer!;
const [door] = BL.portals!;
const up = L.climbs!.find((c) => c.id === 'up')!;
const down = L.climbs!.find((c) => c.id === 'down')!;
const spot = (id: string) => L.toggles!.find((t) => t.id === id)!.spot;
const roof = L.solids.filter((b) => b.style === 'roof');
const climb = (g: Game, dir: 1 | -1) => {
  expect(g.upDown(dir)).toBe(true);
  tick(g, 1.3);
};
const step = (g: Game, dir: 1 | -1) => {
  expect(g.upDown(dir)).toBe(true);
  tick(g, LAYER_SECONDS + 0.05);
};

describe('lane roof', () => {
  it('W climbs from the high deck, S comes back down; walking past the ladder never does', () => {
    const g = new Game(L);
    put(g, 2.0, 3.4);
    expect(go(g, 1, () => p(g).x > 4)).toBe(true);
    expect(p(g).y).toBe(3.4);
    put(g, up.x, 3.4);
    climb(g, 1);
    expect(g.region()).toBe('roof');
    expect(p(g).y).toBe(up.top);
    climb(g, -1);
    expect(g.region()).toBe('high');
  });

  it('F works both ways too, for hands without a W key', () => {
    const g = new Game(L);
    put(g, up.x, up.bottom);
    expect(g.focus?.id).toBe('ladder');
    g.interact();
    tick(g, 1.3);
    expect(p(g).y).toBe(up.top);
    g.interact();
    tick(g, 1.3);
    expect(p(g).y).toBe(up.bottom);
  });

  it('leads left over the awnings by walking alone, and back right with small jumps', () => {
    const g = new Game(L);
    put(g, up.x, up.top);
    expect(go(g, -1, () => p(g).x < down.x + 0.1)).toBe(true);
    expect(p(g).y).toBe(down.top);
    expect(go(g, 1, () => p(g).x > 2 && p(g).y === up.top, true)).toBe(true);
  });

  it('the ladder at the left end is a two-way shortcut to the rack once let down', () => {
    const g = new Game(L);
    put(g, down.x, down.bottom);
    expect(g.upDown(1)).toBe(false);
    put(g, down.x, down.top);
    expect(g.upDown(-1)).toBe(false);
    expect(g.interact()).toBe(true);
    climb(g, -1);
    expect(g.region()).toBe('rack');
    climb(g, 1);
    expect(g.region()).toBe('roof');
  });

  it('cannot be jumped onto from the rack, the bridge or the high deck', () => {
    const g = new Game(L);
    g.thread('upper');
    for (let i = 0; i < 4; i++) g.adjustTension(0.2);
    tick(g, 1.5);
    for (let x = -5.9; x <= 5.9; x += 0.1)
      for (const y of g.surfacesAt(x).filter((h) => !roof.some((b) => b.top === h)))
        for (const b of roof) if (Math.abs(x - Math.max(b.minX, Math.min(b.maxX, x))) < 1.6) expect(b.top - y, `${x}`).toBeGreaterThan(0.63);
  });

  it('falling off it anywhere lands left of the low gates, or on the high deck', () => {
    for (const b of roof)
      for (const [x, move] of [[b.minX + 0.05, -1], [b.maxX - 0.05, 1]])
        for (const jump of [false, true]) {
          const g = new Game(L);
          put(g, x, b.top);
          g.update(DT, { move, jump });
          for (let t = 0; t < 4; t += DT) g.update(DT, { move: t < 0.35 ? move : 0, jump: false });
          expect(p(g).grounded).toBe(true);
          const ok = ['high', 'roof'].includes(g.region()) || p(g).x < 1.6;
          expect(ok, `${x} ${move} → ${g.region()} ${p(g).x}`).toBe(true);
        }
  });

  it('has its own find at the far end, and nothing the exit needs', () => {
    const g = new Game(L);
    put(g, up.x, up.top);
    expect(go(g, 1, () => p(g).x > spot('roofSock').x - 0.1)).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.hasFound('lane-roof-sock')).toBe(true);
    expect(L.exit.requires).toEqual(['sheet', 'pad']);
    expect(guidance(g).title).toContain('屋頂');
  });
});

describe('lane alley', () => {
  it('the door on the rack is barred from inside at first: the low path still takes the ramp', () => {
    const g = new Game(L);
    put(g, door.x, door.y);
    expect(g.upDown(1)).toBe(false);
    expect(g.state.notice).toContain('閂');
    expect(g.focus?.ready).toBe(false);
  });

  it('from the low path: in by the doorframe, up the steps, bar off, out by the rack; then back again', () => {
    const g = new Game(L);
    put(g, BL.portal.x, BL.portal.y);
    step(g, 1);
    expect(go(g, -1, () => Math.abs(p(g).x - door.x) < 0.05)).toBe(true);
    expect(p(g).y).toBe(door.y);
    expect(g.upDown(-1)).toBe(false);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.alleyDoor).toBe(true);
    step(g, -1);
    expect(g.state.layer).toBe(0);
    expect(g.region()).toBe('rack');
    step(g, 1);
    expect(go(g, 1, () => Math.abs(p(g).x - BL.portal.x) < 0.05)).toBe(true);
    step(g, -1);
    expect(g.region()).toBe('low');
  });

  it('comes out before both low gates, so neither can be skipped', () => {
    for (const o of [BL.portal, door])
      for (const id of ['pad', 'sheet']) expect(o.x + o.reach).toBeLessThan(L.toggles!.find((t) => t.id === id)!.gate!.minX);
  });

  it('F takes the parcel in the doorway before the door; before it is there, F opens the way in', () => {
    const g = new Game(L);
    put(g, BL.portal.x, BL.portal.y);
    expect(g.focus?.id).toBe('layer');
    g.state.unlocked = true;
    expect(g.focus?.toggle).toBe('parcel');
    expect(g.upDown(1)).toBe(true);
  });

  it('its presser is only there in the alley, the neighbour only in front', () => {
    const presser = L.residents!.find((r) => r.id === 'lane-presser')!;
    const g = new Game(L);
    put(g, presser.at.x, presser.at.y);
    expect(g.interactions().some((i) => i.key === presser.id)).toBe(false);
    g.state.layer = 1;
    put(g, presser.at.x, presser.at.y);
    expect(g.interactions().some((i) => i.key === presser.id)).toBe(true);
    expect(guidance(g).text).toContain('兩頭');
  });
});

describe('lane loop: saves and revisits', () => {
  it('both shortcuts are kept in a checkpoint', () => {
    const g = new Game(L);
    Object.assign(g.state.toggles, { roofLadder: true, alleyDoor: true });
    tick(g, 1);
    const h = new Game(L);
    restore(h, capture(g)!);
    expect(h.state.toggles).toMatchObject({ roofLadder: true, alleyDoor: true });
  });

  it('a mended level opens with both already open, its find still to take', () => {
    const g = new Game(L);
    applyRepaired(g);
    expect(g.state.toggles).toMatchObject({ roofLadder: true, alleyDoor: true, roofSock: false });
  });

  it('solves the lane as one loop: ramp, alley, bridge, roof, ladder, alley, exit', () => {
    const g = new Game(L);
    expect(go(g, 1, () => p(g).x > spot('template').x - 0.1)).toBe(true);
    expect(g.interact()).toBe(true);
    expect(go(g, -1, () => g.region() === 'rack')).toBe(true);
    g.thread('lower');
    tick(g, 1.5);
    expect(go(g, 1, () => p(g).x > spot('pad').x - 0.1)).toBe(true);
    expect(g.interact()).toBe(true);
    expect(go(g, -1, () => p(g).x < BL.portal.x + 0.05)).toBe(true);
    step(g, 1);
    expect(go(g, -1, () => p(g).x < door.x + 0.05)).toBe(true);
    expect(g.interact()).toBe(true);
    step(g, -1);
    g.thread('upper');
    g.adjustTension(0.2);
    g.adjustTension(0.2);
    tick(g, 1.5);
    expect(go(g, 1, () => p(g).x > spot('sheet').x - 0.1)).toBe(true);
    expect(g.interact()).toBe(true);
    expect(go(g, -1, () => p(g).x < up.x + 0.1)).toBe(true);
    climb(g, 1);
    expect(go(g, -1, () => p(g).x < down.x + 0.1)).toBe(true);
    expect(g.interact()).toBe(true);
    climb(g, -1);
    expect(go(g, 1, () => p(g).x > door.x - 0.1)).toBe(true);
    step(g, 1);
    expect(go(g, 1, () => p(g).x > BL.portal.x - 0.05)).toBe(true);
    step(g, -1);
    // The bridge was never taken down: the exit is reached without threading low again.
    expect(g.state.anchor).toBe('upper');
    expect(go(g, 1, () => g.state.won)).toBe(true);
  });
});
