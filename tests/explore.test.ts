import { describe, expect, it } from 'vitest';
import { Game, type Input, TENSION_STEP } from '../src/game/game';
import { exploreItems } from '../src/game/progress';
import { oldSheetValley as L1 } from '../src/level/oldSheetValley';
import { patchShop as L2 } from '../src/level/patchShop';
import { laundryLane as L3 } from '../src/level/laundryLane';
import { patchworkPlaza as L4 } from '../src/level/patchworkPlaza';
import { returnFerry as L5 } from '../src/level/returnFerry';
import { bellowsDyehouse as L6 } from '../src/level/bellowsDyehouse';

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

describe('補丁工坊 · exploration', () => {
  const thimble = L2.toggles!.find((t) => t.id === 'thimble')!;
  const box = L2.toggles!.find((t) => t.id === 'sewingBox')!;

  it('lists the thimble and the sewing box as the level’s ✦ finds', () => {
    expect(exploreItems(L2).map((i) => i.id)).toEqual(['shop-mouse', 'shop-thimble', 'shop-sewing-box', 'shop-tape', 'shop-pincushion']);
  });

  it('the thimble under the rack comes free only while the rack is up', () => {
    const g = new Game(L2);
    place(g, thimble.spot.x, thimble.spot.y);
    expect(g.interact()).toBe(false);
    expect(g.state.toggles.thimble).toBe(false);
    g.thread('upper');
    tick(g, 1.5);
    for (let i = 0; i < 12; i++) g.adjustTension(TENSION_STEP);
    tick(g, 2);
    expect(g.state.rack).toBeGreaterThan(0.95);
    place(g, thimble.spot.x, thimble.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.thimble).toBe(true);
  });

  it('the sewing box opens once the rack is latched and the patcher has moved', () => {
    const g = new Game(L2);
    place(g, box.spot.x, box.spot.y);
    expect(g.interact()).toBe(false);
    g.state.latched = true;
    place(g, box.spot.x, box.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.sewingBox).toBe(true);
  });

  it('the finds are optional: no exit requirement names them', () => {
    expect(L2.exit.requires ?? []).not.toContain('thimble');
    expect(L2.exit.requires ?? []).not.toContain('sewingBox');
  });
});

describe('雙層曬布巷 · exploration', () => {
  const thread = L3.toggles!.find((t) => t.id === 'dyeThread')!;
  const parcel = L3.toggles!.find((t) => t.id === 'parcel')!;

  it('lists the dyed thread and the parcel as the level’s ✦ finds', () => {
    expect(exploreItems(L3).map((i) => i.id)).toEqual(['lane-mouse', 'lane-dye-thread', 'lane-parcel', 'lane-roof-sock']);
  });

  it('the dyed thread in the stair gap shows once the cloth is lifted off the stairs', () => {
    const g = new Game(L3);
    expect(g.state.anchor).toBe('hang');
    place(g, thread.spot.x, thread.spot.y);
    expect(g.interact()).toBe(false);
    g.thread('lower');
    tick(g, 1.5);
    place(g, thread.spot.x, thread.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.dyeThread).toBe(true);
  });

  it('the dyed thread can be picked up standing on the ramp that sags over the stair', () => {
    const g = new Game(L3);
    g.thread('lower');
    tick(g, 1.5);
    // On the cloth just above the stair (H04 §11.4: the ramp covers it).
    Object.assign(g.state.player, { x: thread.spot.x, y: thread.spot.y + 0.3, vx: 0, vy: 0, grounded: true, onCloth: true });
    expect(g.interactions().some((i) => i.toggle === 'dyeThread' && i.ready)).toBe(true);
    // Still not while the cloth hangs over the stairs.
    g.cut();
    tick(g, 1.5);
    Object.assign(g.state.player, { x: thread.spot.x, y: thread.spot.y, vx: 0, vy: 0, grounded: true, onCloth: false });
    expect(g.interactions().find((i) => i.toggle === 'dyeThread')?.ready).toBe(false);
  });

  it('the neighbour’s parcel is there only after the way is open', () => {
    const g = new Game(L3);
    place(g, parcel.spot.x, parcel.spot.y);
    // F there is the way into the alley meanwhile (H01 §18.49).
    expect(g.interactions().find((i) => i.toggle === 'parcel')?.ready).toBe(false);
    expect(g.focus?.id).toBe('layer');
    g.state.unlocked = true;
    place(g, parcel.spot.x, parcel.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.parcel).toBe(true);
    // Optional: the exit still asks only for the sheet and the pad.
    expect(L3.exit.requires).toEqual(['sheet', 'pad']);
  });
});

describe('百衲布廣場 · exploration', () => {
  const stone = L4.toggles!.find((t) => t.id === 'riverStone')!;
  const sign = L4.toggles!.find((t) => t.id === 'oldSign')!;

  it('lists the river stone and the old sign as the level’s ✦ finds', () => {
    expect(exploreItems(L4).map((i) => i.id)).toEqual(['plaza-mouse', 'plaza-river-stone', 'plaza-old-sign', 'plaza-lane-chalk']);
  });

  it('F beside the leaning board still lays the board; the stone behind it comes after', () => {
    const g = new Game(L4);
    place(g, stone.spot.x, stone.spot.y);
    expect(g.interactions()[0].toggle).toBe('board');
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.board).toBe(true);
    expect(g.state.toggles.riverStone).toBe(false);
    place(g, stone.spot.x, stone.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.riverStone).toBe(true);
  });

  it('the old sign by the hut can be read once the dock lamp is lit', () => {
    const g = new Game(L4);
    place(g, sign.spot.x, sign.spot.y);
    expect(g.interact()).toBe(false);
    g.state.toggles.station = true;
    place(g, sign.spot.x, sign.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.oldSign).toBe(true);
    // Optional: the delivery never waits for the finds.
    expect(L4.delivery!.requires).not.toContain('riverStone');
    expect(L4.delivery!.requires).not.toContain('oldSign');
  });
});

describe('回線渡口 · exploration', () => {
  const wheel = L5.toggles!.find((t) => t.id === 'cartWheel')!;
  const strip = L5.toggles!.find((t) => t.id === 'dyeStrip')!;

  it('lists the cart wheel, the dye strip and the track note as the level’s ✦ finds', () => {
    expect(exploreItems(L5).map((i) => i.id)).toEqual(['ferry-mouse', 'ferry-cart-wheel', 'ferry-dye-strip', 'ferry-track-note']);
  });

  it('the wheel lies on the catch cloth in the river and can be picked up there', () => {
    const g = new Game(L5);
    place(g, wheel.spot.x, wheel.spot.y);
    expect(g.region()).toBe('water');
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.cartWheel).toBe(true);
  });

  it('the dye strip by the dyehouse door does not end the level', () => {
    const g = new Game(L5);
    place(g, strip.spot.x, strip.spot.y);
    expect(g.state.won).toBe(false);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.dyeStrip).toBe(true);
    expect(g.state.won).toBe(false);
  });
});

describe('風箱染坊 · exploration', () => {
  const tag = L6.toggles!.find((t) => t.id === 'laundryTag')!;
  const stamp = L6.toggles!.find((t) => t.id === 'postage')!;

  it('lists the laundry tag and the postage stamp as the level’s ✦ finds', () => {
    expect(exploreItems(L6).map((i) => i.id)).toEqual(['dye-mouse', 'dye-laundry-tag', 'dye-postage']);
  });

  it('the tag is blown down only once the bellows are latched open', () => {
    const g = new Game(L6);
    place(g, tag.spot.x, tag.spot.y);
    expect(g.interact()).toBe(false);
    g.state.reel.latched = true;
    place(g, tag.spot.x, tag.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.laundryTag).toBe(true);
  });

  it('the stamp on the vat floor can be seen once the lining is flipped', () => {
    const g = new Game(L6);
    place(g, stamp.spot.x, stamp.spot.y);
    expect(g.interact()).toBe(false);
    Object.assign(g.state, { flipped: true, flap: 1 });
    place(g, stamp.spot.x, stamp.spot.y);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.postage).toBe(true);
    expect(g.state.won).toBe(false);
  });
});

