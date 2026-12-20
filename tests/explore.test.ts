import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { exploreItems } from '../src/game/progress';
import { oldSheetValley as L1 } from '../src/level/oldSheetValley';

/*
 * ✦ Exploration finds (critters and hidden corners). Written without running: the user has
 * another AI run verification.
 */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
function walkUntil(g: Game, move: number, done: () => boolean, max = 6) {
  for (let t = 0; t < max && !done(); t += DT) g.update(DT, { move, jump: false });
  return done();
}
/** Put the actor down at a spot (tests only), then let it settle. */
function place(g: Game, x: number, y: number) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.2);
}

describe('舊被單谷 · exploration', () => {
  it('lists the mouse and the pocket as the level’s ✦ finds', () => {
    expect(exploreItems(L1).map((i) => i.id)).toEqual(['valley-mouse', 'valley-pocket']);
  });

  it('the thread mouse runs ahead spot by spot and is befriended at the last one', () => {
    const g = new Game(L1);
    const C = L1.critter!;
    expect(g.state.critter.at).toBe(0);
    expect(walkUntil(g, 1, () => g.state.critter.at === 1)).toBe(true);
    tick(g, 1);
    // Not befriendable mid-way: no critter interaction at the valley spot.
    place(g, C.spots[1].x - 0.6, C.spots[1].y);
    tick(g, 1);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x + 0.2, C.spots[2].y);
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    // Stays put afterwards.
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.state.critter.at).toBe(2);
  });

  it('the pocket on the cloth end opens only while the cloth hangs down', () => {
    const pocket = L1.toggles!.find((t) => t.id === 'pocket')!;
    const g = new Game(L1);
    g.thread('upper');
    tick(g, 1);
    place(g, pocket.spot.x, pocket.spot.y);
    expect(g.interact()).toBe(false);
    expect(g.state.toggles.pocket).toBe(false);
    g.cut();
    tick(g, 1.5);
    place(g, pocket.spot.x, pocket.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.pocket).toBe(true);
  });

  it('R resets the mouse to its first spot', () => {
    const g = new Game(L1);
    walkUntil(g, 1, () => g.state.critter.at === 1);
    g.reset();
    expect(g.state.critter).toMatchObject({ at: 0, found: false });
  });
});
