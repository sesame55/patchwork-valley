import { describe, expect, it } from 'vitest';
import { Game, NOTICE_SECONDS, type Input } from '../src/game/game';
import { YARN_FULL_LINE, allStationsDone, yarnComplete, yarnPieces } from '../src/game/progress';
import { LEVEL_ORDER } from '../src/level';
import { bellowsDyehouse } from '../src/level/bellowsDyehouse';
import { invertedPost } from '../src/level/invertedPost';
import { quiltReverse } from '../src/level/quiltReverse';
import { returnFerry } from '../src/level/returnFerry';
import { loopTitle } from '../src/ui/city';

/*
 * H01 §17.5 work package 1: what stays reachable after the win while looking around (留下來逛逛),
 * and what the book and the map may claim from a partial save.
 */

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

// ---------- level 7: the practice mail bag ----------

const P = invertedPost;
const PR = P.reel!;
const SO = P.sorter!;
const FLOOR = PR.handle.y;

function setDisc(g: Game, side: 'back' | 'front') {
  place(g, PR.handle.x, FLOOR);
  expect(g.interact()).toBe(true);
  place(g, mid(side === 'front' ? PR.pad : PR.padBack!), FLOOR);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  place(g, PR.check.x, FLOOR);
  expect(g.interact()).toBe(true);
  g.cut();
}

/** Straight down the lower outlet (no loop, no postmark), out of the door, then stay to look around. */
function deliveredWithoutPostmark(): Game {
  const g = new Game(P);
  g.state.latched = true;
  setDisc(g, 'front');
  place(g, SO.tray.x, SO.tray.y);
  expect(g.interact()).toBe(true);
  tick(g, SO.dropSeconds + 0.5);
  place(g, P.exit.x - 0.6, P.exit.y);
  for (let t = 0; t < 3 && !g.state.won; t += DT) g.update(DT, { move: 1, jump: false });
  expect(g.state.won).toBe(true);
  expect(g.state.sorter.postmark).toBe(false);
  return g;
}

const practice = (g: Game) => g.interactions().find((i) => i.id === 'place');

describe('倒掛郵局 · practice mail bag after the win (H01 §17.5 #1)', () => {
  it('is not offered before choosing to look around', () => {
    const g = deliveredWithoutPostmark();
    place(g, SO.tray.x, SO.tray.y);
    expect(g.practiceOffered).toBe(false);
    expect(practice(g)).toBeUndefined();
  });

  it('only rides the upper loop: gives the postmark once, never reopens or redelivers anything', () => {
    const g = deliveredWithoutPostmark();
    g.roam();
    expect(g.practiceOffered).toBe(true);
    // The disc still points down: the bag waits for the upper outlet.
    place(g, SO.tray.x, SO.tray.y);
    expect(practice(g)).toMatchObject({ ready: false, reason: SO.texts.practiceUp });
    expect(g.interact()).toBe(false);
    // Unlatch (no line: back to the middle), turn it up, latch, send the practice bag.
    place(g, PR.check.x, FLOOR);
    expect(g.interact()).toBe(true);
    setDisc(g, 'back');
    place(g, SO.tray.x, SO.tray.y);
    expect(practice(g)?.ready).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.sorter.practice).toBe(0);
    // The disc can't be let go while the bag rides it.
    place(g, PR.check.x, FLOOR);
    expect(g.interactions().find((i) => i.id === 'reelCheck')?.ready).toBe(false);
    tick(g, SO.loopSeconds + 0.5);
    expect(g.state.sorter).toMatchObject({ basket: 'delivered', postmark: true, practice: -1 });
    expect(g.state.unlocked).toBe(true);
    expect(g.state.won).toBe(true);
    expect(g.state.roaming).toBe(true);
    // Postmark in hand: the practice bag is gone.
    expect(g.practiceOffered).toBe(false);
    place(g, SO.tray.x, SO.tray.y);
    expect(practice(g)).toBeUndefined();
  });

  it('is not offered when an earlier run already has the postmark', () => {
    const g = deliveredWithoutPostmark();
    g.known = new Set([SO.collect]);
    g.roam();
    expect(g.practiceOffered).toBe(false);
  });

  it('R clears a practice bag in flight', () => {
    const g = deliveredWithoutPostmark();
    g.roam();
    g.state.sorter.practice = 0.5;
    g.reset();
    expect(g.state.sorter.practice).toBe(-1);
    expect(g.state.won).toBe(false);
  });
});

// ---------- other levels: optional finds tied to a mechanism stay reachable after the win ----------

describe('after the win, mechanism-bound finds can still be taken (H01 §17.5 #5)', () => {
  it('回線渡口: the ripple rubbing after the basket was handed over', () => {
    const g = new Game(returnFerry);
    const R = returnFerry.reel!;
    const F = returnFerry.ferry!;
    // As after the handover: the raft rests at the far bank, the basket is gone.
    Object.assign(g.state, { won: true });
    Object.assign(g.state.ferry, { basket: 'handed', raftX: F.xs[0] });
    g.roam();
    place(g, R.handle.x, R.handle.y);
    expect(g.interact()).toBe(true);
    place(g, mid(R.pad), R.pad.y);
    expect(g.adjustTension(0.2)).toBe(true);
    tick(g, 0.8);
    const ripple = returnFerry.toggles!.find((t) => t.id === 'ripple')!;
    place(g, ripple.spot.x, ripple.spot.y);
    const it = g.interactions().find((i) => i.toggle === 'ripple');
    expect(it?.ready).toBe(true);
    expect(g.interact()).toBe(true);
    expect(g.state.toggles.ripple).toBe(true);
  });

  it('風箱染坊: the stamp rubbing after the basket went down the ramp', () => {
    const L = bellowsDyehouse;
    const R = L.reel!;
    const g = new Game(L);
    // As after sending: bellows latched at the second tooth, line wound back, baffle down.
    Object.assign(g.state, { won: true, flipped: true });
    Object.assign(g.state.reel, { latched: true, teeth: 2, anim: 2 });
    g.state.toggles.baffle = true;
    g.roam();
    // Unlatch without the line: the bellows fall back; hook, wrap the post, pull one tooth.
    place(g, R.check.x, R.check.y);
    expect(g.interact()).toBe(true);
    expect(g.state.reel.teeth).toBe(0);
    place(g, R.handle.x, R.handle.y);
    expect(g.interact()).toBe(true);
    place(g, R.post!.spot.x, R.post!.spot.y);
    expect(g.interact()).toBe(true);
    place(g, mid(R.pad), R.pad.y);
    expect(g.adjustTension(0.2)).toBe(true);
    tick(g, 0.6);
    const stamp = L.toggles!.find((t) => t.id === 'stamp')!;
    place(g, stamp.spot.x, stamp.spot.y);
    expect(g.interactions().find((i) => i.toggle === 'stamp')?.ready).toBe(true);
    expect(g.interact()).toBe(true);
  });

  it('every level: looking around unfreezes input and the critter can still be befriended', () => {
    for (const L of LEVEL_ORDER) {
      if (!L.critter) continue;
      const g = new Game(L);
      g.state.won = true;
      expect(g.frozen).toBe(true);
      g.roam();
      expect(g.frozen).toBe(false);
      const last = L.critter.spots.length - 1;
      Object.assign(g.state.critter, { at: last, from: last, t: 1 });
      const c = L.critter.spots[last];
      place(g, c.x, c.y);
      expect(g.interactions().some((i) => i.id === 'critter'), L.id).toBe(true);
    }
  });
});

// ---------- the yarn story (H01 §17.5 #2) ----------

describe('線團鼠 · part 8 alone does not fill the ball', () => {
  const ids = LEVEL_ORDER.map((L) => L.critter!.id);

  it('part 8 tells only its own piece', () => {
    const line = quiltReverse.critter!.yarn!.line;
    expect(line).not.toContain('滿');
    expect(line).not.toBe(YARN_FULL_LINE);
    expect(quiltReverse.critter!.doneText).not.toContain('滿');
  });

  it('full only with eight different parts, in any order', () => {
    expect(yarnComplete([quiltReverse.critter!.id])).toBe(false);
    expect(yarnComplete(ids.slice(0, 7))).toBe(false);
    // Duplicates and unknown ids never make up for a missing part.
    expect(yarnComplete([...ids.slice(1), ids[1], 'unknown'])).toBe(false);
    expect(yarnComplete([...ids].reverse())).toBe(true);
    expect(yarnPieces(ids).map((p) => p.part)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

// ---------- the map's last stitch (H01 §17.5 #3) ----------

describe('城市地圖 · 08 → 01 only claims a whole city when every station is mended', () => {
  const all = LEVEL_ORDER.map((L) => L.id);

  it('only 08 finished: the loop stitch names the gaps', () => {
    expect(allStationsDone([quiltReverse.id])).toBe(false);
    const t = loopTitle([quiltReverse.id]);
    expect(t).not.toContain('整座城');
    expect(t).toContain('7 站');
  });

  it('checks every station by id, not the list length', () => {
    const fake = [...all.slice(0, 7), all[0], 'not-a-level'];
    expect(fake.length).toBeGreaterThanOrEqual(all.length);
    expect(allStationsDone(fake)).toBe(false);
    expect(loopTitle(fake)).not.toContain('整座城');
    expect(allStationsDone(all)).toBe(true);
    expect(loopTitle(all)).toContain('整座城');
  });
});

// ---------- messages after the win (H01 §17.5 #4) ----------

describe('messages fade on the interface clock, also while looking around', () => {
  it('a new message after the win fades after about six seconds; play time stays put', () => {
    const g = new Game(invertedPost);
    tick(g, 1);
    g.state.won = true;
    const playTime = g.state.time;
    g.roam();
    expect(g.noticeFaded).toBe(false);
    tick(g, NOTICE_SECONDS - 1);
    expect(g.noticeFaded).toBe(false);
    tick(g, 1.5);
    expect(g.noticeFaded).toBe(true);
    expect(g.state.time).toBe(playTime);
    g.say('又一句');
    expect(g.noticeFaded).toBe(false);
  });
});
