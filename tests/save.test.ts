import { beforeEach, describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import {
  clearCheckpoint,
  loadProgress,
  parseProgress,
  record,
  saveCheckpoint,
  setLastLevel,
  setLastViewed,
  setQuest,
  storageAvailable,
} from '../src/game/progress';
import { applyRepaired, capture, restore } from '../src/game/save';
import { LEVEL_ORDER } from '../src/level';
import { invertedPost } from '../src/level/invertedPost';
import { oldSheetValley } from '../src/level/oldSheetValley';
import { patchShop } from '../src/level/patchShop';
import { quiltReverse } from '../src/level/quiltReverse';
import { returnFerry } from '../src/level/returnFerry';

/* H01 §18.2 存檔分層: old saves, new fields, stable checkpoints and mended revisits. */

const KEY = 'patchwork-valley.progress.v1';
const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
function place(g: Game, x: number, y: number) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.2);
}
const mid = (p: { minX: number; maxX: number }) => (p.minX + p.maxX) / 2;

/** A plain in-memory localStorage for the storage functions. */
class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, String(v));
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}
let mem: MemoryStorage;
beforeEach(() => {
  mem = new MemoryStorage();
  (globalThis as { localStorage?: unknown }).localStorage = mem;
});

describe('save format: old saves keep everything', () => {
  it('a v3.23 save (levels + found only) loads with safe defaults for the new fields', () => {
    const p = parseProgress(JSON.stringify({ levels: ['old-sheet-valley'], found: ['shop-sample', 'valley-mouse'] }));
    expect(p).toEqual({
      levels: ['old-sheet-valley'],
      found: ['shop-sample', 'valley-mouse'],
      lastLevel: null,
      lastViewed: null,
      quests: {},
      checkpoints: {},
      seen: [],
    });
  });

  it('broken or foreign data never throws and keeps what is valid', () => {
    expect(parseProgress('{not json').levels).toEqual([]);
    expect(parseProgress('[1,2]').found).toEqual([]);
    const p = parseProgress(
      JSON.stringify({ levels: ['a', 3, null], quests: { kid: 'done', x: 'weird' }, checkpoints: { a: { v: 9 } }, lastLevel: 5 }),
    );
    expect(p.levels).toEqual(['a']);
    expect(p.quests).toEqual({ kid: 'done' });
    expect(p.checkpoints).toEqual({});
    expect(p.lastLevel).toBeNull();
  });

  it('writing new fields keeps the old ones', () => {
    mem.setItem(KEY, JSON.stringify({ levels: ['patch-shop'], found: ['shop-sample'] }));
    setLastLevel('laundry-lane');
    setQuest('valley-kid', 'met');
    setQuest('valley-kid', 'done');
    setQuest('valley-kid', 'met'); // never goes back
    record('seen', 'story-cards');
    record('found', 'shop-sample'); // dedup
    const p = loadProgress();
    expect(p.levels).toEqual(['patch-shop']);
    expect(p.found).toEqual(['shop-sample']);
    expect(p.lastLevel).toBe('laundry-lane');
    expect(p.quests['valley-kid']).toBe('done');
    expect(p.seen).toEqual(['story-cards']);
    expect(storageAvailable()).toBe(true);
  });

  it('opening, refreshing or browsing a level never moves 繼續 (lastLevel); only playing does', () => {
    setLastLevel('patch-shop'); // played 02
    setLastViewed('old-sheet-valley'); // home page opens 01
    setLastViewed('laundry-lane'); // browsed 03 from the picker
    setLastViewed('laundry-lane'); // refreshed
    let p = loadProgress();
    expect(p.lastLevel).toBe('patch-shop');
    expect(p.lastViewed).toBe('laundry-lane');
    setLastLevel('laundry-lane'); // then really played 03
    p = loadProgress();
    expect(p.lastLevel).toBe('laundry-lane');
    expect(parseProgress(JSON.stringify({ lastViewed: 4 })).lastViewed).toBeNull();
  });

  it('without storage nothing throws and the run goes on', () => {
    (globalThis as { localStorage?: unknown }).localStorage = undefined;
    expect(storageAvailable()).toBe(false);
    expect(record('levels', 'x')).toBe(false);
    setLastLevel('x');
    expect(loadProgress().levels).toEqual([]);
  });
});

describe('stable checkpoints', () => {
  it('level 2: latch and flip survive a reload; the actor comes back at the spawn', () => {
    const g = new Game(patchShop);
    Object.assign(g.state, { latched: true, rack: 1, flipped: true });
    g.thread('upper');
    tick(g, 1);
    place(g, 3, 2.5);
    const c = capture(g)!;
    expect(c).toMatchObject({ latched: true, flipped: true, anchor: 'upper' });
    saveCheckpoint(patchShop.id, c);
    const h = new Game(patchShop);
    restore(h, loadProgress().checkpoints[patchShop.id]);
    expect(h.state).toMatchObject({ latched: true, flipped: true, anchor: 'upper', transition: 1 });
    expect(h.state.player).toMatchObject({ x: patchShop.spawn.x, y: patchShop.spawn.y, grounded: true });
    tick(h, 1);
    expect(h.state.player.grounded).toBe(true);
    clearCheckpoint(patchShop.id);
    expect(loadProgress().checkpoints[patchShop.id]).toBeUndefined();
  });

  it('nothing in motion is captured', () => {
    const g = new Game(oldSheetValley);
    g.thread('upper');
    expect(capture(g)).toBeNull(); // cloth still threading
    tick(g, 1.5);
    expect(capture(g)).not.toBeNull();
    const f = new Game(returnFerry);
    f.state.ferry.riding = 1;
    expect(capture(f)).toBeNull();
    const p = new Game(invertedPost);
    p.state.sorter.basket = 'loop';
    expect(capture(p)).toBeNull();
    const w = new Game(oldSheetValley);
    w.state.won = true;
    expect(capture(w)).toBeNull();
  });

  it('a hooked, unlatched body line is not kept: the raft comes back resting far, not mid-river', () => {
    const g = new Game(returnFerry);
    const R = returnFerry.reel!;
    place(g, R.handle.x, R.handle.y);
    g.interact();
    place(g, mid(R.pad), R.pad.y);
    g.adjustTension(0.2);
    tick(g, 0.8);
    const c = capture(g)!;
    expect(c.reel).toBeNull();
    const h = new Game(returnFerry);
    restore(h, c);
    expect(h.state.reel).toMatchObject({ hooked: false, latched: false, teeth: 0 });
    expect(h.state.ferry.raftX).toBe(returnFerry.ferry!.xs[0]);
  });

  it('level 8: finished stages come back, the line unhooked', () => {
    const g = new Game(quiltReverse);
    g.state.toggles.clothEnd = true;
    g.state.stage = 1;
    g.state.stageTeeth = [2];
    const h = new Game(quiltReverse);
    restore(h, capture(g)!);
    expect(h.state.stage).toBe(1);
    expect(h.state.stageTeeth).toEqual([2]);
    expect(h.state.toggles.clothEnd).toBe(true);
    expect(h.state.reel.hooked).toBe(false);
  });

  it('winning toggles and unknown ids are never restored', () => {
    const g = new Game(returnFerry);
    const c = capture(g)!;
    restore(g, { ...c, toggles: ['handover', 'no-such-toggle', 'cartWheel'] });
    expect(g.state.toggles.handover).toBe(false);
    expect(g.state.toggles.cartWheel).toBe(true);
    expect('no-such-toggle' in g.state.toggles).toBe(false);
    expect(g.state.won).toBe(false);
  });
});

describe('revisit: every finished level opens mended', () => {
  for (const L of LEVEL_ORDER) {
    it(`${L.id}: looked around freely, nothing optional filled in, R keeps it mended`, () => {
      const g = new Game(L);
      g.afterReset = applyRepaired;
      g.reset();
      const s = g.state;
      expect(s.won && s.roaming).toBe(true);
      expect(g.frozen).toBe(false);
      expect(s.unlocked).toBe(true);
      // No find is handed out by mending the world.
      for (const t of L.toggles ?? []) if (t.collect || t.curio) expect(s.toggles[t.id], t.id).toBe(false);
      expect(s.sample).toBe(false);
      expect(s.critter.found).toBe(false);
      expect(s.sorter.postmark).toBe(false);
      // Stands still and stays on the ground.
      tick(g, 2);
      expect(s.player.grounded).toBe(true);
      expect(Math.abs(s.player.x - L.spawn.x)).toBeLessThan(0.05);
      expect(s.ferry.riding).toBe(0);
      if (L.cover) expect(s.flipped).toBe(true);
      if (L.rack) expect(s.latched).toBe(true);
      // R: back to the entrance, still mended.
      s.player.x += 1;
      g.reset();
      expect(g.state.won && g.state.roaming && g.state.unlocked).toBe(true);
      expect(g.state.player.x).toBe(L.spawn.x);
    });
  }

  it('01: the mended bridge carries you across to the right bank', () => {
    const g = new Game(oldSheetValley);
    g.afterReset = applyRepaired;
    g.reset();
    expect(g.passable).toBe(true);
    tick(g, 5, { move: 1, jump: false });
    expect(g.region()).toBe('right');
  });

  it('07: the practice mail bag is offered in a mended post office without the postmark', () => {
    const g = new Game(invertedPost);
    g.afterReset = applyRepaired;
    g.reset();
    expect(g.practiceOffered).toBe(true);
    g.known = new Set([invertedPost.sorter!.collect]);
    expect(g.practiceOffered).toBe(false);
  });
});
