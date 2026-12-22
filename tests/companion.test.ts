import { describe, expect, it } from 'vitest';
import { YARN_PARTS, exploreItems, yarnPieces } from '../src/game/progress';
import { LEVEL_ORDER } from '../src/level';
import { Game } from '../src/game/game';
import { oldSheetValley } from '../src/level/oldSheetValley';
import { patchShop } from '../src/level/patchShop';
import { laundryLane } from '../src/level/laundryLane';
import { patchworkPlaza } from '../src/level/patchworkPlaza';
import { returnFerry } from '../src/level/returnFerry';
import { bellowsDyehouse } from '../src/level/bellowsDyehouse';
import { invertedPost } from '../src/level/invertedPost';
import { quiltReverse } from '../src/level/quiltReverse';

/*
 * 線團鼠 (H01 §15.5): the cross-level companion's pieces of thread. Written without running: the
 * user has another AI run verification.
 */

describe('線團鼠 · pieces of thread', () => {
  it('level 1 has the first piece, under the old save id', () => {
    const C = oldSheetValley.critter!;
    expect(C.id).toBe('valley-mouse');
    expect(C.name).toBe('線團鼠');
    expect(C.yarn?.part).toBe(1);
  });

  it('a piece counts only once its level’s 線團鼠 is befriended', () => {
    expect(yarnPieces([])).toEqual([]);
    expect(yarnPieces(['valley-pocket'])).toEqual([]);
    const got = yarnPieces(['valley-mouse']);
    expect(got).toHaveLength(1);
    expect(got[0].part).toBe(1);
    expect(got[0].level).toBe(oldSheetValley);
  });

  it('parts are unique, within 1–8, and in story order', () => {
    const parts = LEVEL_ORDER.flatMap((L) => (L.critter?.yarn ? [L.critter.yarn.part] : []));
    expect(new Set(parts).size).toBe(parts.length);
    for (const p of parts) {
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(YARN_PARTS);
    }
    const all = yarnPieces(LEVEL_ORDER.flatMap((L) => (L.critter ? [L.critter.id] : [])));
    expect(all.map((x) => x.part)).toEqual([...parts].sort((a, b) => a - b));
  });

  it('all eight levels carry one piece each: the whole story, 1–8', () => {
    const parts = LEVEL_ORDER.flatMap((L) => (L.critter?.yarn ? [L.critter.yarn.part] : []));
    expect([...parts].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(yarnPieces(LEVEL_ORDER.map((L) => L.critter!.id))).toHaveLength(YARN_PARTS);
  });
});

describe('線團鼠 · level 2 (補丁工坊)', () => {
  const C = patchShop.critter!;
  /** Put the actor down at a spot (tests only) and let the critter react. */
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 2, with its own save id', () => {
    expect(C.id).toBe('shop-mouse');
    expect(C.yarn?.part).toBe(2);
  });

  it('runs to the lower floor, then to the right platform, and is befriended there', () => {
    const g = new Game(patchShop);
    place(g, C.spots[0].x - 0.5, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x + 0.5, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
  });

  it('its last spot is clear of the cover cord and the sewing box', () => {
    const g = new Game(patchShop);
    const last = C.spots[2];
    Object.assign(g.state.critter, { at: 2, from: 1, t: 1 });
    place(g, last.x, last.y);
    expect(g.interactions()[0]?.id).toBe('critter');
  });

  it('is not needed for the exit', () => {
    expect(patchShop.exit.requires ?? []).not.toContain('shop-mouse');
  });
});

describe('線團鼠 · level 3 (雙層曬布巷)', () => {
  const C = laundryLane.critter!;
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 3, with its own save id; not there at the spawn', () => {
    expect(C.id).toBe('lane-mouse');
    expect(C.yarn?.part).toBe(3);
    const g = new Game(laundryLane);
    for (let i = 0; i < 60; i++) g.update(1 / 120, { move: 0, jump: false });
    expect(g.state.critter.at).toBe(0);
  });

  it('rack → pit → high deck, befriended there before the sheet clip', () => {
    const g = new Game(laundryLane);
    place(g, C.spots[0].x - 0.5, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x + 0.5, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    expect(g.state.toggles.sheet).toBeFalsy();
  });
});

describe('線團鼠 · level 4 (百衲布廣場)', () => {
  const C = patchworkPlaza.critter!;
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 4, with its own save id; not there at the spawn', () => {
    expect(C.id).toBe('plaza-mouse');
    expect(C.yarn?.part).toBe(4);
    const g = new Game(patchworkPlaza);
    for (let i = 0; i < 60; i++) g.update(1 / 120, { move: 0, jump: false });
    expect(g.state.critter.at).toBe(0);
  });

  it('station → low floor → yard, befriended there before the board is laid', () => {
    const g = new Game(patchworkPlaza);
    place(g, C.spots[0].x - 0.5, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x + 0.4, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    expect(g.state.toggles.board).toBeFalsy();
  });
});

describe('線團鼠 · level 5 (回線渡口)', () => {
  const C = returnFerry.critter!;
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 5, with its own save id; not there at the spawn', () => {
    expect(C.id).toBe('ferry-mouse');
    expect(C.yarn?.part).toBe(5);
    const g = new Game(returnFerry);
    for (let i = 0; i < 60; i++) g.update(1 / 120, { move: 0, jump: false });
    expect(g.state.critter.at).toBe(0);
  });

  it('runs once the player steps onto the pad', () => {
    const g = new Game(returnFerry);
    const pad = returnFerry.reel!.pad;
    place(g, (pad.minX + pad.maxX) / 2, pad.y);
    expect(g.state.critter.at).toBe(1);
  });

  it('left bank → river → right bank, befriended there before the handover', () => {
    const g = new Game(returnFerry);
    place(g, C.spots[0].x + 0.5, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x + 0.4, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    expect(g.state.won).toBe(false);
  });
});

describe('線團鼠 · level 6 (風箱染坊)', () => {
  const C = bellowsDyehouse.critter!;
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 6, with its own save id; not set off at the spawn', () => {
    expect(C.id).toBe('dye-mouse');
    expect(C.yarn?.part).toBe(6);
    const g = new Game(bellowsDyehouse);
    for (let i = 0; i < 60; i++) g.update(1 / 120, { move: 0, jump: false });
    expect(g.state.critter.at).toBe(0);
  });

  it('runs once the player reaches the bellows handle', () => {
    const g = new Game(bellowsDyehouse);
    const h = bellowsDyehouse.reel!.handle;
    place(g, h.x, h.y);
    expect(g.state.critter.at).toBe(1);
  });

  it('bellows → right high platform → vat floor, befriended there, not won', () => {
    const g = new Game(bellowsDyehouse);
    place(g, C.spots[0].x + 0.4, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x + 0.4, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    expect(g.state.won).toBe(false);
  });
});

describe('線團鼠 · level 7 (倒掛郵局)', () => {
  const C = invertedPost.critter!;
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 7 and the first of the level’s ✦ finds; not there at the spawn', () => {
    expect(C.id).toBe('post-mouse');
    expect(C.yarn?.part).toBe(7);
    expect(exploreItems(invertedPost).map((i) => i.id)).toEqual(['post-mouse', 'post-chute-letter', 'post-home-letter', 'post-slot-tag']);
    const g = new Game(invertedPost);
    for (let i = 0; i < 60; i++) g.update(1 / 120, { move: 0, jump: false });
    expect(g.state.critter.at).toBe(0);
  });

  it('left bank edge → lower floor → by the crooked-window door, befriended there, not won', () => {
    const g = new Game(invertedPost);
    place(g, C.spots[0].x - 0.5, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x + 0.4, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    expect(g.state.won).toBe(false);
  });
});

describe('線團鼠 · level 8 (被單的另一面)', () => {
  const C = quiltReverse.critter!;
  function place(g: Game, x: number, y: number) {
    Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
  }

  it('is piece 8 and the first of the level’s ✦ finds; not there at the spawn', () => {
    expect(C.id).toBe('reverse-mouse');
    expect(C.yarn?.part).toBe(8);
    expect(exploreItems(quiltReverse).map((i) => i.id)).toEqual(['reverse-mouse', 'reverse-button', 'reverse-child-sketch']);
    const g = new Game(quiltReverse);
    for (let i = 0; i < 60; i++) g.update(1 / 120, { move: 0, jump: false });
    expect(g.state.critter.at).toBe(0);
  });

  it('runs as you come to the cloth end', () => {
    const g = new Game(quiltReverse);
    const end = quiltReverse.toggles!.find((t) => t.id === 'clothEnd')!;
    place(g, end.spot.x, end.spot.y);
    expect(g.state.critter.at).toBe(1);
  });

  it('left bank → right bank → under the crooked window, befriended there, not won', () => {
    const g = new Game(quiltReverse);
    place(g, C.spots[0].x + 0.5, C.spots[0].y);
    expect(g.state.critter.at).toBe(1);
    place(g, C.spots[1].x - 0.4, C.spots[1].y);
    expect(g.state.critter.at).toBe(2);
    place(g, C.spots[2].x, C.spots[2].y);
    expect(g.interactions()[0]?.id).toBe('critter');
    expect(g.interact()).toBe(true);
    expect(g.state.critter.found).toBe(true);
    expect(g.state.won).toBe(false);
  });
});
