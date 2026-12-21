import { describe, expect, it } from 'vitest';
import { Game, LAYER_SECONDS, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { patchworkPlaza as L } from '../src/level/patchworkPlaza';

/* H05 §13: level 4's plank walk beside the cart track (back layer, option A). */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, s: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
const walk = (g: Game, dir: number, s: number) => tick(g, s, { move: dir, jump: false });
const BL = L.backLayer!;
const LOW = BL.portal.y;
const chalk = L.toggles!.find((t) => t.id === 'laneChalk')!;

function atPortal(g: Game) {
  Object.assign(g.state.player, { x: BL.portal.x, y: LOW, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
}
function goBack(g: Game) {
  atPortal(g);
  expect(g.stepLayer(1)).toBe(true);
  tick(g, LAYER_SECONDS + 0.05);
  expect(g.state.layer).toBe(1);
}

describe('plaza lane: where it is', () => {
  it('the way in is on the low floor past the foot of the stairs, short of the trench', () => {
    const g = new Game(L);
    for (let t = 0; t < 15 && !g.atPortal; t += DT) g.update(DT, { move: 1, jump: false });
    expect(g.atPortal).toBe(true);
    expect(g.region()).toBe('low');
  });

  it('the lane stops before the trench: no way round the board', () => {
    expect(BL.bounds.maxX).toBeLessThan(0.8);
    const g = new Game(L);
    goBack(g);
    walk(g, 1, 3);
    expect(g.state.player.x).toBeCloseTo(BL.bounds.maxX);
    expect(g.state.player.y).toBe(LOW);
    expect(g.region()).toBe('back');
  });

  it('from the far right end of the lane, S still steps back out', () => {
    const g = new Game(L);
    goBack(g);
    walk(g, 1, 3);
    expect(g.atPortal).toBe(true);
    expect(g.stepLayer(-1)).toBe(true);
    tick(g, LAYER_SECONDS + 0.05);
    expect(g.state.layer).toBe(0);
  });

  it('it runs left under the station, which the front cannot reach (the stairs wall it off)', () => {
    const g = new Game(L);
    goBack(g);
    walk(g, -1, 5);
    expect(g.state.player.x).toBeCloseTo(BL.bounds.minX);
    expect(g.state.player.y).toBe(LOW);
    expect(BL.bounds.minX).toBeLessThan(-2.6);
  });

  it('F names both sides; stepping out says 廣場前面', () => {
    const g = new Game(L);
    atPortal(g);
    expect(g.interactions().find((i) => i.id === 'layer')?.name).toBe(BL.name);
    goBack(g);
    expect(g.interactions().find((i) => i.id === 'layer')?.name).toBe('廣場前面');
    expect(g.stepLayer(-1)).toBe(true);
    expect(g.state.notice).toContain('廣場前面');
  });
});

describe('plaza lane: separate from the main line', () => {
  it('the bridge and mechanisms are out of reach, with the lane’s own line', () => {
    const g = new Game(L);
    goBack(g);
    expect(g.thread('upper')).toBe(false);
    expect(g.state.notice).toBe(BL.blocked);
    expect(g.state.anchor).toBe('hang');
  });

  it('the chalk marks only from the lane, and they are optional', () => {
    const g = new Game(L);
    Object.assign(g.state.player, { x: chalk.spot.x, y: LOW });
    expect(g.interactions().some((i) => i.toggle === 'laneChalk')).toBe(false);
    goBack(g);
    walk(g, -1, 5);
    Object.assign(g.state.player, { x: chalk.spot.x, y: LOW, vx: 0 });
    const ids = g.interactions().map((i) => i.toggle ?? i.id);
    expect(ids).toEqual(['laneChalk']);
    expect(g.interact()).toBe(true);
    expect(g.hasFound('plaza-lane-chalk')).toBe(true);
    expect(L.delivery!.requires).not.toContain('laneChalk');
  });

  it('the guide says the lane is optional and points back to the plaza', () => {
    const g = new Game(L);
    goBack(g);
    const gd = guidance(g);
    expect(gd.title).toContain(BL.name);
    expect(gd.text).toContain('廣場前面');
  });

  it('the 線團鼠 at the foot of the stairs is not startled from the lane', () => {
    const g = new Game(L);
    goBack(g);
    Object.assign(g.state.critter, { at: 1, from: 1, t: 1 });
    Object.assign(g.state.player, { x: L.critter!.spots[1].x, y: LOW });
    tick(g, 0.3);
    expect(g.state.critter.at).toBe(1);
  });

  it('R puts you back in front', () => {
    const g = new Game(L);
    goBack(g);
    g.reset();
    expect(g.state.layer).toBe(0);
  });
});
