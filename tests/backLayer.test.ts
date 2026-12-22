import { describe, expect, it } from 'vitest';
import { DoorSense } from '../src/game/doors';
import { BACK_BLOCKED, Game, LAYER_SECONDS, type Input } from '../src/game/game';
import { applyRepaired, capture, restore } from '../src/game/save';
import { LEVEL_ORDER } from '../src/level';
import { patchShop as L } from '../src/level/patchShop';

/* H01 §18.13: level 2's back workroom (2.5D greybox). */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, s: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
const BL = L.backLayer!;
const TOP = BL.portal.y;

function atPortal(g: Game) {
  Object.assign(g.state.player, { x: BL.portal.x, y: TOP, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
}
function goBack(g: Game) {
  atPortal(g);
  expect(g.stepLayer(1)).toBe(true);
  tick(g, LAYER_SECONDS + 0.05);
  expect(g.state.layer).toBe(1);
}
const walk = (g: Game, dir: number, s: number) => tick(g, s, { move: dir, jump: false });

describe('back layer: entering and leaving', () => {
  it('W only works at the portal; S only from the back', () => {
    const g = new Game(L);
    expect(g.stepLayer(1)).toBe(false); // at the spawn, far from the curtain
    atPortal(g);
    expect(g.stepLayer(-1)).toBe(false); // already in front
    expect(g.stepLayer(1)).toBe(true);
    expect(g.state.layer).toBe(0); // still stepping
    tick(g, LAYER_SECONDS + 0.05);
    expect(g.state.layer).toBe(1);
    expect(g.stepLayer(1)).toBe(false);
    expect(g.stepLayer(-1)).toBe(true);
    tick(g, LAYER_SECONDS + 0.05);
    expect(g.state.layer).toBe(0);
    expect(g.state.player.x).toBeCloseTo(BL.portal.x);
  });

  it('input is ignored while stepping', () => {
    const g = new Game(L);
    atPortal(g);
    g.stepLayer(1);
    walk(g, 1, LAYER_SECONDS * 0.8);
    expect(g.state.player.x).toBeCloseTo(BL.portal.x);
  });

  it('the portal is one of F’s targets too, with its own name', () => {
    const g = new Game(L);
    atPortal(g);
    const it = g.interactions().find((i) => i.id === 'layer');
    expect(it?.name).toBe(BL.name);
    g.setFocus(it);
    expect(g.interact()).toBe(true);
    tick(g, LAYER_SECONDS + 0.05);
    expect(g.state.layer).toBe(1);
    expect(g.interactions().find((i) => i.id === 'layer')?.name).toBe('工坊前面');
  });
});

describe('back layer: separate collision and interactions', () => {
  it('its own floor and bounds: no cloth, no front walls, no falling into the valley', () => {
    const g = new Game(L);
    g.thread('upper');
    g.adjustTension(0.6);
    tick(g, 1);
    goBack(g);
    walk(g, 1, 3);
    expect(g.state.player.x).toBeCloseTo(BL.bounds.maxX);
    expect(g.state.player.y).toBe(TOP); // the front bank ends at −2.05 and the bridge starts there
    expect(g.state.player.onCloth).toBe(false);
    walk(g, -1, 3);
    expect(g.state.player.x).toBeCloseTo(BL.bounds.minX);
    expect(g.region()).toBe('back');
  });

  it('the bridge and mechanisms are out of reach there, and say so', () => {
    const g = new Game(L);
    goBack(g);
    expect(g.thread('upper')).toBe(false);
    expect(g.state.notice).toBe(BACK_BLOCKED);
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.cut()).toBe(false);
    expect(g.state.anchor).toBe('hang');
  });

  it('back finds only from the back; front things never from the back', () => {
    const tape = L.toggles!.find((t) => t.id === 'backTape')!;
    const g = new Game(L);
    Object.assign(g.state.player, { x: tape.spot.x, y: TOP, vx: 0, vy: 0, grounded: true, onCloth: false });
    expect(g.interactions().some((i) => i.toggle === 'backTape')).toBe(false);
    goBack(g);
    Object.assign(g.state.player, { x: tape.spot.x, y: TOP });
    const ids = g.interactions().map((i) => i.toggle ?? i.id);
    expect(ids).toEqual(['backTape']);
    expect(g.interact()).toBe(true);
    expect(g.hasFound('shop-tape')).toBe(true);
    // The 線團鼠's first spot is on the left bank in front: walking past it in the back leaves it be.
    const C = L.critter!;
    Object.assign(g.state.critter, { at: 0, from: 0, t: 1 }); // (standing at the portal in front startled it)
    Object.assign(g.state.player, { x: C.spots[0].x, y: TOP });
    tick(g, 0.3);
    expect(g.state.critter.at).toBe(0);
  });

  it('the door to 01 is not reachable from the back layer', () => {
    const g = new Game(L);
    goBack(g);
    const doors = new DoorSense(g, () => new Set(['old-sheet-valley']));
    Object.assign(g.state.player, { x: BL.bounds.minX, y: TOP });
    for (let i = 0; i < 200; i++) expect(doors.step(DT, -1)).toBeUndefined();
    expect(doors.near).toBeUndefined();
  });
});

describe('back layer: the main line never needs it; reset, save and revisit', () => {
  it('nothing on the main line is in the back layer', () => {
    // Finds, or a shortcut (level 3's alley door).
    for (const lv of LEVEL_ORDER)
      for (const t of lv.toggles ?? []) if (t.layer) expect(t.optional && (t.curio || t.mended), `${lv.id} ${t.id}`).toBe(true);
  });

  it('R puts you back in front', () => {
    const g = new Game(L);
    goBack(g);
    g.reset();
    expect(g.state.layer).toBe(0);
    expect(g.state.layerMove).toBeNull();
  });

  it('no checkpoint mid-step; a checkpoint restores in front with the find kept', () => {
    const g = new Game(L);
    atPortal(g);
    g.stepLayer(1);
    tick(g, 0.1);
    expect(capture(g)).toBeNull();
    tick(g, LAYER_SECONDS);
    const pin = L.toggles!.find((t) => t.id === 'backPincushion')!;
    Object.assign(g.state.player, { x: pin.spot.x, y: TOP });
    g.setFocus(g.interactions().find((i) => i.toggle === 'backPincushion'));
    expect(g.interact()).toBe(true);
    const c = capture(g)!;
    expect(c).not.toBeNull();
    const g2 = new Game(L);
    restore(g2, c);
    expect(g2.state.layer).toBe(0);
    expect(g2.state.toggles.backPincushion).toBe(true);
  });

  it('a revisit (mended world) starts in front and the back room still works', () => {
    const g = new Game(L);
    g.afterReset = applyRepaired;
    g.reset();
    expect(g.state.layer).toBe(0);
    g.roam();
    goBack(g);
  });
});
