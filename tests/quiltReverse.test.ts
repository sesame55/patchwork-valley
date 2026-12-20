import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { lineSnag } from '../src/game/reel';
import { LEVEL_ORDER, nextLevel } from '../src/level';
import { invertedPost } from '../src/level/invertedPost';
import { quiltReverse as L } from '../src/level/quiltReverse';

/*
 * Level 8 · 被單的另一面: three body-line stages (left half-window, right half-window over the post,
 * the last red line with the residents' sewing), the ladder put up after stage 0, the rubbing and the
 * ✦ finds gated by stage, and the exit that never opens by walking. Written without running: the user
 * has another AI run verification.
 */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
/** Put the actor down at a spot (tests only), then let it settle. */
function place(g: Game, x: number, y: number) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.2);
}
const [S0, S1, S2] = L.reelStages!;
const TOP = S0.handle.y;
const FLOOR = S0.pad.y;
const mid = (p: { minX: number; maxX: number }) => (p.minX + p.maxX) / 2;
const toggle = (id: string) => L.toggles!.find((t) => t.id === id)!;

function hook(g: Game, R = g.reelDef!) {
  place(g, R.handle.x, R.handle.y);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.hooked).toBe(true);
}
function pullAll(g: Game, R = g.reelDef!) {
  place(g, mid(R.pad), R.pad.y);
  for (let i = 0; i < R.teeth; i++) {
    expect(g.adjustTension(0.2)).toBe(true);
    tick(g, R.toothSeconds + 0.3);
  }
  expect(g.state.reel.teeth).toBe(R.teeth);
}
function latch(g: Game, R = g.reelDef!) {
  place(g, R.check.x, R.check.y);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.latched).toBe(true);
}
function turnClothEnd(g: Game) {
  const t = toggle('clothEnd');
  place(g, t.spot.x, t.spot.y);
  expect(g.interact()).toBe(true);
  expect(g.state.toggles.clothEnd).toBe(true);
}
function stage0(g: Game) {
  turnClothEnd(g);
  hook(g, S0);
  pullAll(g, S0);
  latch(g, S0);
  expect(g.cut()).toBe(true);
  expect(g.state.stage).toBe(1);
}
function stage1(g: Game) {
  hook(g, S1);
  place(g, S1.post!.spot.x, S1.post!.spot.y);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.wrapped).toBe(true);
  pullAll(g, S1);
  latch(g, S1);
  expect(g.cut()).toBe(true);
  expect(g.state.stage).toBe(2);
}

describe('被單的另一面 · level order and data', () => {
  it('follows the post office and is the last level', () => {
    expect(LEVEL_ORDER.indexOf(L)).toBe(7);
    expect(nextLevel(invertedPost)).toBe(L);
  });
  it('reel is the first stage; the last stage is the finale', () => {
    expect(L.reel).toBe(S0);
    expect(S2.finale).toBeTruthy();
    expect(S0.finale).toBeUndefined();
    expect(S1.finale).toBeUndefined();
  });
});

describe('被單的另一面 · stage 0: left half-window', () => {
  it('the handle shows only once the cloth end is turned over', () => {
    const g = new Game(L);
    place(g, S0.handle.x, TOP);
    g.interact();
    expect(g.state.reel.hooked).toBe(false);
    turnClothEnd(g);
    hook(g, S0);
  });

  it('two teeth, latch, X: the stage stays and the next begins at tooth 0', () => {
    const g = new Game(L);
    stage0(g);
    expect(g.state.stageTeeth[0]).toBe(S0.teeth);
    expect(g.state.reel).toMatchObject({ hooked: false, teeth: 0, latched: false, wrapped: false });
    expect(g.reelDef).toBe(S1);
  });

  it('X before latching lets the left half fall back and stays on stage 0', () => {
    const g = new Game(L);
    turnClothEnd(g);
    hook(g, S0);
    pullAll(g, S0);
    expect(g.cut()).toBe(true);
    expect(g.state.stage).toBe(0);
    expect(g.state.reel.teeth).toBe(0);
  });
});

describe('被單的另一面 · return ladder', () => {
  it('is not there until the left half-window is done', () => {
    const lad = L.ladders![0];
    const g = new Game(L);
    place(g, lad.x + 0.25, FLOOR);
    tick(g, 0.6, { move: -1, jump: false });
    expect(g.state.climb).toBeFalsy();
    expect(g.state.player.y).toBeLessThan(1);

    const h = new Game(L);
    stage0(h);
    place(h, lad.x + 0.25, FLOOR);
    tick(h, 0.6, { move: -1, jump: false });
    tick(h, 3);
    expect(h.state.player.y).toBeCloseTo(TOP, 1);
  });
});

describe('被單的另一面 · stage 1: right half-window over the post', () => {
  it('straight from the right handle the line scrapes the bank edge; wrapped, it runs clear', () => {
    const g = new Game(L);
    stage0(g);
    hook(g, S1);
    place(g, mid(S1.pad), FLOOR);
    expect(lineSnag(g)).not.toBe(null);
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.state.reel.teeth).toBe(0);

    place(g, S1.post!.spot.x, TOP);
    expect(g.interact()).toBe(true);
    expect(g.state.reel.wrapped).toBe(true);
    // Its own words, not the dyehouse's vat rim.
    expect(g.state.notice).toContain('岸邊');
    expect(g.state.notice).not.toContain('缸沿');
    place(g, mid(S1.pad), FLOOR);
    expect(lineSnag(g)).toBe(null);
  });

  it('pull, latch, X: on to the last stage, the left half stays', () => {
    const g = new Game(L);
    stage0(g);
    stage1(g);
    expect(g.state.stageTeeth).toEqual([S0.teeth, S1.teeth]);
    expect(g.reelDef).toBe(S2);
  });

  it('X before latching resets only the right half', () => {
    const g = new Game(L);
    stage0(g);
    hook(g, S1);
    place(g, S1.post!.spot.x, TOP);
    g.interact();
    pullAll(g, S1);
    expect(g.cut()).toBe(true);
    expect(g.state.stage).toBe(1);
    expect(g.state.reel.teeth).toBe(0);
    expect(g.state.stageTeeth[0]).toBe(S0.teeth);
  });
});

describe('被單的另一面 · stage 2: the last red line', () => {
  it('X before the white line is sewn winds it back and nothing is won', () => {
    const g = new Game(L);
    stage0(g);
    stage1(g);
    hook(g, S2);
    pullAll(g, S2);
    tick(g, S2.finale!.sewSeconds * 0.3);
    expect(g.state.sew).toBeGreaterThan(0);
    expect(g.state.sew).toBeLessThan(1);
    expect(g.cut()).toBe(true);
    expect(g.state.won).toBe(false);
    expect(g.state.stage).toBe(2);
    expect(g.state.reel.teeth).toBe(0);
    expect(g.state.sew).toBe(0);
  });

  it('there is no check on the last stage', () => {
    const g = new Game(L);
    stage0(g);
    stage1(g);
    hook(g, S2);
    pullAll(g, S2);
    expect(g.interactions().some((it) => it.id === 'reelCheck')).toBe(false);
  });

  it('hold until sewn, then X: the path holds and the level is won', () => {
    const g = new Game(L);
    stage0(g);
    stage1(g);
    hook(g, S2);
    pullAll(g, S2);
    tick(g, S2.finale!.sewSeconds + 0.5);
    expect(g.state.sew).toBeGreaterThanOrEqual(1);
    expect(g.state.won).toBe(false);
    expect(g.cut()).toBe(true);
    expect(g.state.won).toBe(true);
  });
});

describe('被單的另一面 · optional finds', () => {
  it('the exit never opens by walking', () => {
    const g = new Game(L);
    place(g, L.exit.x, L.exit.y);
    tick(g, 0.5);
    expect(g.state.won).toBe(false);
  });

  it('the window rubbing only once both halves are joined', () => {
    const t = toggle('windowRubbing');
    const g = new Game(L);
    place(g, t.spot.x, t.spot.y);
    g.interact();
    expect(g.state.toggles.windowRubbing).toBeFalsy();
    stage0(g);
    stage1(g);
    place(g, t.spot.x, t.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.windowRubbing).toBe(true);
  });

  it('the old button is there from the start; the child sketch after stage 0', () => {
    const g = new Game(L);
    const b = toggle('oldButton');
    place(g, b.spot.x, b.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.oldButton).toBe(true);

    const c = toggle('childSketch');
    place(g, c.spot.x, c.spot.y);
    g.interact();
    expect(g.state.toggles.childSketch).toBeFalsy();
    stage0(g);
    place(g, c.spot.x, c.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.childSketch).toBe(true);
  });
});

describe('被單的另一面 · after the ending', () => {
  it('留下來逛逛: the level stays won and the rubbing can still be taken', () => {
    const g = new Game(L);
    stage0(g);
    stage1(g);
    hook(g, S2);
    pullAll(g, S2);
    tick(g, S2.finale!.sewSeconds + 0.5);
    expect(g.cut()).toBe(true);
    expect(g.state.won).toBe(true);
    const t = toggle('windowRubbing');
    place(g, t.spot.x, t.spot.y);
    expect(g.interact()).toBe(false);
    g.roam();
    expect(g.state.roaming).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.windowRubbing).toBe(true);
    expect(g.state.won).toBe(true);
    g.reset();
    expect(g.state.roaming).toBe(false);
    expect(g.state.notice).toBe(L.lines!.opening);
  });
});
