import { describe, expect, it } from 'vitest';
import {
  BASKET, COLUMNS, FESTIVAL, LINE, PATCHES, TAILOR, after, cellHere, cellOf, festivalOpen, festivalWaiting, inBasket, joined, quilt, solved,
} from '../src/game/festival';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { LETTERS } from '../src/game/letters';
import type { QuestState } from '../src/game/progress';
import { applyRepaired } from '../src/game/save';
import { LEVEL_ORDER } from '../src/level';
import { patchworkPlaza as L } from '../src/level/patchworkPlaza';

/* 廣場縫補節, part 1: the great quilt (H01 §18.46, §18.65). */

const DT = 1 / 120;
const tick = (g: Game, s: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
type Quests = Record<string, QuestState>;
const every = new Set(LEVEL_ORDER.map((l) => l.id));
const two = (): Quests => Object.fromEntries(LETTERS.slice(0, 2).map((l) => [l.id, 'done' as const]));
const asked = (): Quests => ({ ...two(), [FESTIVAL]: 'met' });
function visit(quests: Quests, mended = every): Game {
  const g = new Game(L);
  g.quests = { ...quests };
  g.mended = mended;
  g.finishedBefore = true;
  g.onQuest = (q, s) => (quests[q] = s);
  g.afterReset = applyRepaired;
  g.reset();
  return g;
}
const put = (g: Game, x: number, y = 0.42) => {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
};
const find = (g: Game, key: string) => g.interactions().find((i) => i.key === key);
const press = (g: Game, key: string, ok = true) => {
  const it = find(g, key);
  expect(it, key).toBeTruthy();
  g.setFocus(it);
  expect(g.interact()).toBe(ok);
};
/** Take patch n out of the basket, set the row, sew it into cell c. */
const sew = (g: Game, n: number, c: number) => {
  put(g, BASKET.x);
  for (let i = 0; i < 9 && quilt(g).hand !== n; i++) press(g, 'basket');
  expect(quilt(g).hand).toBe(n);
  row(g, cellOf(c).row);
  put(g, COLUMNS[cellOf(c).col]);
  expect(cellHere(g)).toBe(c);
  press(g, 'cell');
};
const row = (g: Game, r: 0 | 1) => {
  while (quilt(g).up !== (r === 0)) {
    expect(g.adjustTension(r === 0 ? 0.2 : -0.2)).toBe(true);
    tick(g, 0.05);
  }
  tick(g, 0.8);
};

describe('the quilt is the city map', () => {
  it('two rows as on the map, and the line goes once round through all eight', () => {
    expect([1, 2, 3, 4].map((n) => cellOf(n))).toEqual([0, 1, 2, 3].map((col) => ({ col, row: 1 })));
    expect([8, 7, 6, 5].map((n) => cellOf(n))).toEqual([0, 1, 2, 3].map((col) => ({ col, row: 0 })));
    const q = { cells: [0, ...PATCHES], hand: 0, lift: 0, up: false, fails: 0 };
    expect(PATCHES.every((n) => joined(q, n))).toBe(true);
    const opposite = { left: 'right', right: 'left', up: 'down', down: 'up' };
    for (const n of PATCHES) expect(LINE[after(n)].from).toBe(opposite[LINE[n].to]);
  });

  it('only the map’s layout joins every line', () => {
    let whole = 0;
    const walk = (cells: number[], left: number[]) => {
      if (!left.length) whole += PATCHES.every((n) => joined({ cells, hand: 0, lift: 0, up: false, fails: 0 }, n)) ? 1 : 0;
      for (const n of left) walk([...cells, n], left.filter((x) => x !== n));
    };
    walk([0], PATCHES);
    expect(whole).toBe(1);
  });
});

describe('when', () => {
  it('all eight stations and any two of the errands and letters', () => {
    expect(festivalOpen({ finished: every, quests: two() })).toBe(true);
    expect(festivalOpen({ finished: every, quests: { [LETTERS[0].id]: 'done' } })).toBe(false);
    const seven = new Set([...every].slice(1));
    expect(festivalOpen({ finished: seven, quests: Object.fromEntries(LETTERS.map((l) => [l.id, 'done' as const])) })).toBe(false);
  });

  it('the tailor asks first; a first clear and a fresh try know nothing of it', () => {
    const r = L.residents!.find((x) => x.id === TAILOR)!;
    const q = two();
    const g = visit(q);
    expect(guidance(g).title).toContain('老裁縫');
    put(g, BASKET.x);
    expect(find(g, 'basket')).toBeUndefined();
    g.talk(r);
    expect(q[FESTIVAL]).toBe('met');
    expect(find(g, 'basket')).toBeTruthy();
    const again = new Game(L);
    again.quests = asked();
    again.mended = every;
    again.finishedBefore = true;
    put(again, BASKET.x);
    expect(find(again, 'basket')).toBeUndefined();
    expect(guidance(again).title).not.toContain('縫補節');
    const early = visit({});
    early.talk(r);
    expect(early.quests[FESTIVAL]).toBeUndefined();
  });
});

describe('sewing', () => {
  for (const order of [PATCHES, [8, 3, 5, 1, 6, 2, 4, 7]])
    it(`any order: ${order.join('')}`, () => {
      const q = asked();
      const g = visit(q);
      for (const n of order) sew(g, n, n);
      expect(solved(quilt(g))).toBe(true);
      expect(g.state.notice).toContain('地圖');
      expect(PATCHES.every((n) => q[`${FESTIVAL}-${n}`] === 'done')).toBe(true);
      expect(festivalWaiting({ finished: every, quests: q })).toBe(false);
      // Finished: nothing to take off by accident.
      expect(g.interactions().some((i) => i.key === 'cell' || i.key === 'basket')).toBe(false);
    });

  it('all wrong first, then by swapping only; nothing is ever lost', () => {
    const g = visit(asked());
    PATCHES.forEach((n) => sew(g, n, after(n)));
    const q = quilt(g);
    const count = () => new Set([...q.cells.filter(Boolean), ...inBasket(q), ...(q.hand ? [q.hand] : [])]).size;
    expect(inBasket(q)).toEqual([]);
    expect(count()).toBe(8);
    // Take one down, then carry each on to its own place.
    row(g, cellOf(1).row);
    put(g, COLUMNS[cellOf(1).col]);
    press(g, 'cell');
    for (let i = 0; i < 9 && !solved(q); i++) {
      const c = q.hand;
      row(g, cellOf(c).row);
      put(g, COLUMNS[cellOf(c).col]);
      press(g, 'cell');
      expect(count()).toBe(8);
    }
    expect(solved(q)).toBe(true);
  });

  it('R or another visit keeps what stands in its place; the rest is back in the basket', () => {
    const q = asked();
    let g = visit(q);
    sew(g, 2, 2);
    sew(g, 6, 7);
    put(g, BASKET.x);
    press(g, 'basket');
    const check = () => {
      expect(quilt(g).cells[2]).toBe(2);
      expect(inBasket(quilt(g)).length).toBe(7);
    };
    g.reset();
    check();
    g = visit(q);
    check();
    // Taken off again, it is no longer kept.
    row(g, 1);
    put(g, COLUMNS[1]);
    press(g, 'cell');
    g = visit(q);
    expect(inBasket(quilt(g)).length).toBe(8);
  });

  it('waits for the quilt to stop, and says how to lift it with the bridge unhooked', () => {
    const g = visit(asked());
    put(g, BASKET.x);
    press(g, 'basket');
    put(g, COLUMNS[1]);
    g.adjustTension(-0.2);
    tick(g, 0.1);
    press(g, 'cell', false);
    tick(g, 0.8);
    press(g, 'cell');
    g.cut();
    tick(g, 1);
    expect(quilt(g).up).toBe(false);
    expect(guidance(g).text).toContain('按 1');
    g.thread('upper');
    g.adjustTension(0.2);
    tick(g, 1);
    expect(quilt(g).up).toBe(true);
  });

  it('the yard can be walked to and out of on foot, whatever the bridge does', () => {
    const g = visit(asked());
    put(g, 0.3);
    tick(g, 3, { move: 1, jump: false });
    expect(g.state.player.x).toBeGreaterThan(5);
    g.adjustTension(-0.2);
    tick(g, 5, { move: -1, jump: false });
    expect(g.state.player.x).toBeLessThan(0.6);
  });
});
