import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import type { QuestState } from '../src/game/progress';
import { applyRepaired } from '../src/game/save';
import { FINALE, SPOTS, finaleOn, replayFinale, skipFinale } from '../src/game/river';
import { BLANK, STRAY } from '../src/game/stray';
import { returnFerry as L } from '../src/level/returnFerry';

/* 沒有地址的信, part 2: paper boats at level 5 (H01 §18.52, §18.63). */

const DT = 1 / 120;
const tick = (g: Game, s: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
type Quests = Record<string, QuestState>;
const BOATS = ['stray-bridge', 'stray-button', 'stray-indigo'];
const bag = (): Quests => ({ [STRAY]: 'done', [BLANK]: 'met', ...Object.fromEntries(BOATS.map((b) => [b, 'met' as const])) });
function visit(quests: Quests): Game {
  const g = new Game(L);
  g.quests = { ...quests };
  g.finishedBefore = true;
  g.onQuest = (q, s) => (quests[q] = s);
  g.afterReset = applyRepaired;
  g.reset();
  return g;
}
const put = (g: Game, x: number, y: number) => {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
};
const keys = (g: Game) => g.interactions().map((i) => i.key ?? '');
const press = (g: Game, key: string) => {
  const it = g.interactions().find((i) => i.key === key);
  expect(it, key).toBeTruthy();
  g.setFocus(it);
  expect(g.interact()).toBe(true);
};
const spot = (id: string) => SPOTS.find((s) => s.id === id)!;
/** Board the raft wherever it lies and wind it across. */
const cross = (g: Game) => {
  put(g, g.state.ferry.raftX, 2);
  const w = g.interactions().find((i) => i.id === 'winder');
  g.setFocus(w);
  expect(g.interact()).toBe(true);
  tick(g, 3.5);
};
const setDown = (g: Game, at: string, boat: string) => {
  if (at === 'raft') cross(g);
  else put(g, spot(at).x, spot(at).y);
  press(g, `${at}:${boat}`);
};

describe('river: the spots', () => {
  it('the two boards are the hung boards of the track walk', () => {
    for (const id of ['right', 'left']) {
      const s = spot(id);
      const b = L.solids.find((x) => x.style === 'roof' && x.minX < s.x && x.maxX > s.x)!;
      expect(b.top).toBe(s.y);
      expect(s.x - s.reach).toBeGreaterThan(b.minX);
      expect(s.x + s.reach).toBeLessThan(b.maxX);
    }
  });
});

describe('river: when', () => {
  it('nothing without the boats, and nothing while the level is played from scratch', () => {
    const g = visit({});
    put(g, spot('right').x, spot('right').y);
    expect(keys(g).some((k) => k.startsWith('right'))).toBe(false);
    cross(g);
    expect(g.state.ferry.riding).toBe(0);
    // Letters still being sorted are not boats.
    const sorting = visit({ ...bag(), [STRAY]: 'met' });
    put(sorting, spot('right').x, spot('right').y);
    expect(keys(sorting).some((k) => k.startsWith('right'))).toBe(false);
    const again = new Game(L);
    again.quests = bag();
    again.finishedBefore = true;
    put(again, spot('right').x, spot('right').y);
    expect(keys(again).some((k) => k.startsWith('right'))).toBe(false);
    expect(guidance(again).title).not.toContain('河燈');
  });
});

describe('river: setting them down', () => {
  for (const order of [['right', 'left', 'raft'], ['raft', 'right', 'left'], ['left', 'raft', 'right']])
    it(`${order.join(' → ')}, then the blank one`, () => {
      const q = bag();
      const g = visit(q);
      expect(guidance(g).title).toContain('河燈');
      order.forEach((at, i) => {
        setDown(g, at, BOATS[i]);
        expect(q[BOATS[i]]).toBe('done');
        expect(g.state.notice).toContain('「');
        if (at !== 'raft') expect(keys(g).some((k) => k.startsWith(at))).toBe(false);
        else if (i < 2) {
          // One boat a place: only on across, then the raft reaches the bank.
          expect(keys(g).filter((k) => k.startsWith('raft'))).toEqual(['raft:go']);
          press(g, 'raft:go');
          tick(g, 2);
          expect(g.state.ferry.riding).toBe(0);
          expect(g.state.river.stop).toBe('');
        }
      });
      // Mid-river with the last of the three: the blank one follows at once. Else another crossing.
      if (order[2] !== 'raft') cross(g);
      expect(g.state.river.stop).toBe('wait');
      press(g, 'raft:blank');
      expect(q[BLANK]).toBe('done');
      expect(finaleOn(g)).toBe(true);
      const x = g.state.player.x;
      tick(g, 1, { move: 1, jump: true });
      expect(g.state.player.x).toBeCloseTo(x, 2);
      tick(g, FINALE.SECONDS);
      expect(finaleOn(g)).toBe(false);
      tick(g, 2);
      expect(g.state.ferry.riding).toBe(0);
      expect(g.state.player.grounded).toBe(true);
      // Never again: not here, not on the next visit.
      cross(g);
      expect(g.state.ferry.riding).toBe(0);
      const next = visit(q);
      cross(next);
      expect(next.state.ferry.riding).toBe(0);
      expect(guidance(next).title).not.toContain('河燈');
    });

  it('the ending can be skipped, and the raft still reaches the bank', () => {
    const q: Quests = { ...bag(), ...Object.fromEntries(BOATS.map((b) => [b, 'done' as const])), 'stray-at-raft': 'done', 'stray-at-left': 'done', 'stray-at-right': 'done' };
    const g = visit(q);
    cross(g);
    press(g, 'raft:blank');
    tick(g, 0.5);
    skipFinale(g);
    expect(finaleOn(g)).toBe(false);
    tick(g, 2);
    expect(g.state.ferry.riding).toBe(0);
  });

  it('never stuck: pass without setting one down, R mid-river, and the bell with nobody aboard', () => {
    const q = bag();
    const g = visit(q);
    cross(g);
    expect(g.state.river.stop).toBe('wait');
    // Held in by the rails, wherever they walk.
    tick(g, 2, { move: 1, jump: true });
    expect(Math.abs(g.state.player.x)).toBeLessThan(0.8);
    put(g, 0, 2);
    press(g, 'raft:go');
    tick(g, 2);
    expect(g.state.ferry.riding).toBe(0);
    // Back the other way it stops once more.
    cross(g);
    expect(g.state.river.stop).toBe('wait');
    g.reset();
    expect(g.state.ferry.riding).toBe(0);
    expect(g.state.river.stop).toBe('');
    expect(BOATS.every((b) => q[b] === 'met')).toBe(true);
    // Called over from the far bank: it does not stop for nobody.
    put(g, L.ferry!.bellFar.x, L.ferry!.bellFar.y);
    g.setFocus(g.interactions().find((i) => i.id === 'bellFar'));
    expect(g.interact()).toBe(true);
    tick(g, 3.5);
    expect(g.state.ferry.riding).toBe(0);
  });
});

describe('river: on foot', () => {
  it('from the entrance, by walking, hopping and the ladder only: three boats, the blank one, ashore', () => {
    const q = bag();
    const g = visit(q);
    const p = () => g.state.player;
    /** Hold a direction, hopping at ledges, until standing by `x`; turn back after a hop too far. */
    const walk = (x: number, near = 0.1) => {
      for (let t = 0; t < 25 && !(p().grounded && Math.abs(p().x - x) < near); t += DT) {
        const move = Math.sign(x - p().x);
        const ledge = p().grounded && !g.surfacesAt(p().x + move * 0.12).some((h) => Math.abs(h - p().y) < 0.25);
        g.update(DT, { move, jump: ledge });
      }
      tick(g, 0.2);
      expect(Math.abs(p().x - x), `walk to ${x}`).toBeLessThan(near + 0.15);
    };
    const ladder = L.climbs!.find((c) => c.id === 'down')!;
    walk(ladder.x);
    expect(g.upDown(1)).toBe(true);
    tick(g, 1.3);
    walk(spot('left').x, 0.3);
    expect(p().y).toBeCloseTo(spot('left').y, 2);
    press(g, `left:${BOATS[0]}`);
    walk(spot('right').x, 0.3);
    expect(p().y).toBeCloseTo(spot('right').y, 2);
    press(g, `right:${BOATS[1]}`);
    walk(ladder.x);
    expect(g.upDown(-1)).toBe(true);
    tick(g, 1.3);
    walk(g.state.ferry.raftX);
    expect(g.region()).toBe('raft');
    g.setFocus(g.interactions().find((i) => i.id === 'winder'));
    expect(g.interact()).toBe(true);
    tick(g, 3);
    press(g, `raft:${BOATS[2]}`);
    tick(g, 1);
    press(g, 'raft:blank');
    tick(g, FINALE.SECONDS + 2);
    walk(3);
    expect(p().y).toBe(2);
    expect([...BOATS, BLANK].every((b) => q[b] === 'done')).toBe(true);
  });
});

describe('river: afterwards', () => {
  const all = (): Quests => ({ ...bag(), ...Object.fromEntries([...BOATS, BLANK].map((b) => [b, 'done' as const])) });

  it('seen again from the book: everything is back as it was, skipped or not, and nothing is saved', () => {
    for (const skip of [false, true]) {
      const q = all();
      const g = visit(q);
      put(g, spot('left').x, spot('left').y);
      const before = structuredClone([g.state.player.x, g.state.player.y, g.state.ferry, g.state.reel]);
      const saved = { ...q };
      expect(replayFinale(g)).toBe(true);
      expect(replayFinale(g)).toBe(false);
      tick(g, 1, { move: 1, jump: true });
      expect(g.state.ferry.raftX).toBe(0);
      if (skip) skipFinale(g);
      else tick(g, FINALE.SECONDS);
      expect(finaleOn(g)).toBe(false);
      tick(g, 0.1);
      expect([g.state.player.x, g.state.player.y, g.state.ferry, g.state.reel]).toEqual(before);
      expect(g.state.river.stop).toBe('');
      expect(q).toEqual(saved);
    }
  });

  it('can be seen again while the raft is crossing or on a ladder, which then carry on', () => {
    const g = visit(all());
    put(g, g.state.ferry.raftX, 2);
    g.setFocus(g.interactions().find((i) => i.id === 'winder'));
    g.interact();
    tick(g, 1);
    const x = g.state.ferry.raftX;
    replayFinale(g);
    skipFinale(g);
    expect(g.state.ferry.raftX).toBe(x);
    tick(g, 3);
    expect(g.state.ferry.riding).toBe(0);
    put(g, L.climbs![0].x, L.climbs![0].bottom);
    expect(g.upDown(1)).toBe(true);
    tick(g, 0.3);
    replayFinale(g);
    skipFinale(g);
    tick(g, 1.5);
    expect(g.state.player.y).toBeCloseTo(L.climbs![0].top, 2);
  });

  it('not before all four are down, nor while the level is played from scratch', () => {
    expect(replayFinale(visit({ ...all(), [BLANK]: 'met' }))).toBe(false);
    const again = new Game(L);
    again.quests = all();
    again.finishedBefore = true;
    expect(replayFinale(again)).toBe(false);
  });

  it('the receiver counted the lights: once a visit, and only to someone they have met', () => {
    const r = L.residents![0];
    const g = visit(all());
    g.talk(r);
    expect(g.state.talk!.line).toBe(r.lines.first);
    g.talk(r);
    expect(g.state.talk!.line).toContain('四盞');
    g.talk(r);
    expect(g.state.talk!.line).not.toContain('四盞');
  });
});
