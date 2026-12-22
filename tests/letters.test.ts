import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { CARRIER, HANDOUT, HOME_FIND, LETTERS, basketFull, heldLetters } from '../src/game/letters';
import { parseProgress, type QuestState } from '../src/game/progress';
import { applyRepaired } from '../src/game/save';
import { LEVELS, LEVEL_ORDER } from '../src/level';

/* 郵差的三封信 (H01 §18.39, §18.41). */

const DT = 1 / 120;
const step = (g: Game, seconds: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
type Save = { quests: Record<string, QuestState>; found: Set<string> };
const save = (found: string[] = []): Save => ({ quests: {}, found: new Set(found) });
const POST = 'inverted-post';

/** A finished level opened with this save, standing where its resident can be talked to. */
function visit(id: string, sv: Save, finished = true): Game {
  const g = new Game(LEVELS[id]);
  g.known = sv.found;
  g.quests = { ...sv.quests };
  g.finishedBefore = finished;
  g.onQuest = (q, s) => (sv.quests[q] = s);
  if (finished) {
    g.afterReset = applyRepaired;
    g.reset();
  }
  const r = g.level.residents![0];
  Object.assign(g.state.player, { x: Math.min(5.6, g.residentX(r)), y: r.from?.y ?? r.at.y, vx: 0, vy: 0, grounded: true, onCloth: false });
  step(g, 0.05);
  return g;
}
const use = (g: Game, key: string) => {
  const it = g.interactions().find((i) => i.key === key);
  expect(it, `${key} in ${g.level.id}`).toBeTruthy();
  g.setFocus(it);
  expect(g.interact()).toBe(true);
  return g.state.talk!.line;
};
const homes = LEVEL_ORDER.filter((L) => L.residents && L.id !== POST);

describe('letters: data', () => {
  it('each goes to a real resident, and everyone else has a clue about it', () => {
    const ids = homes.map((L) => L.residents![0].id);
    for (const l of LETTERS) {
      expect(ids).toContain(l.to);
      expect(Object.keys(l.clues).sort()).toEqual(ids.filter((x) => x !== l.to).sort());
    }
  });

  it('the envelope never gives the name or the station away', () => {
    for (const l of LETTERS) {
      const L = homes.find((x) => x.residents![0].id === l.to)!;
      expect(l.name + l.look).not.toContain(L.name);
      expect(l.name + l.look).not.toContain(L.residents![0].name);
    }
  });
});

describe('letters: the basket in 07', () => {
  it('opens once 07 is finished, hands out two letters once, and the carrier mentions the third', () => {
    const sv = save();
    expect(visit(POST, sv, false).interactions().some((i) => i.id === 'letter')).toBe(false);
    const g = visit(POST, sv);
    expect(guidance(g).text).toContain('取信籃裡有信');
    expect(g.focus?.key).toBe('basket');
    expect(use(g, 'basket')).toBe(HANDOUT);
    expect(sv.quests).toEqual({ 'letter-blue': 'met', 'letter-three': 'met' });
    expect(basketFull(g)).toBe(false);
    expect(g.interactions().some((i) => i.id === 'letter')).toBe(false);
    expect(use(g, CARRIER)).toContain('歪窗小門後面');
    expect(basketFull(visit(POST, sv))).toBe(false); // after a reload too
  });
});

describe('letters: handing over', () => {
  it('talk comes first; giving a letter is a choice, and a wrong one is only a clue', () => {
    const sv = save([HOME_FIND]);
    use(visit(POST, sv), 'basket');
    for (const L of homes) {
      const g = visit(L.id, sv);
      const who = L.residents![0].id;
      const mine = g.interactions().filter((i) => i.kind === 'resident');
      expect(mine.map((i) => i.id), L.id).toEqual(['resident', 'letter', 'letter', 'letter']);
      const before = JSON.stringify(sv.quests);
      for (const l of LETTERS.filter((x) => x.to !== who)) expect(use(g, l.id)).toBe(l.clues[who]);
      expect(JSON.stringify(sv.quests)).toBe(before);
      expect(heldLetters(g)).toHaveLength(3);
    }
  });

  it('any order works, each only once, through reloads and R', () => {
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const order of orders) {
      const sv = save([HOME_FIND]);
      use(visit(POST, sv), 'basket');
      for (const i of order) {
        const l = LETTERS[i];
        const L = homes.find((x) => x.residents![0].id === l.to)!;
        const g = visit(L.id, sv);
        expect(use(g, l.id)).toBe(l.thanks);
        expect(g.interactions().some((x) => x.key === l.id)).toBe(false);
        g.reset();
        expect(heldLetters(g)).not.toContain(l);
      }
      expect(sv.quests).toMatchObject({ 'letter-blue': 'done', 'letter-three': 'done', 'letter-home': 'done' });
      expect(use(visit(POST, sv), CARRIER)).toContain('三封都到了');
    }
  });

  it('the save keeps them (same `quests` field, old saves untouched)', () => {
    const p = parseProgress(JSON.stringify({ quests: { 'letter-blue': 'done', 'letter-three': 'met' } }));
    expect(p.quests).toEqual({ 'letter-blue': 'done', 'letter-three': 'met' });
    expect(heldLetters({ quests: p.quests, hasFound: () => false }).map((l) => l.id)).toEqual(['letter-three']);
  });

  it('carrying letters changes nothing in a level’s simulation', () => {
    for (const L of homes) {
      const a = new Game(L);
      const b = new Game(L);
      b.quests = { 'letter-blue': 'met', 'letter-three': 'met', 'letter-home': 'met' };
      step(a, 0.5);
      step(b, 0.5);
      expect(JSON.stringify(b.state)).toBe(JSON.stringify(a.state));
    }
  });

  it('06: from the door of 07, the dyer is reached by going up and threading the bridge', () => {
    const g = visit('bellows-dyehouse', save());
    Object.assign(g.state.player, { x: 1.1, y: 0.42 });
    step(g, 3, { move: -1, jump: false });
    for (let i = 0; i < 600 && g.state.player.x < -3; i++) g.update(DT, { move: 1, jump: false });
    step(g, 0.2);
    expect(g.state.player.y).toBeCloseTo(2.5, 1);
    expect(g.thread('upper')).toBe(true);
    step(g, 1.5);
    step(g, 6, { move: 1, jump: false });
    expect(g.interactions().some((i) => i.key === 'dye-artisan')).toBe(true);
  });
});
