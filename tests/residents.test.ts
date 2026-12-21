import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import type { QuestState } from '../src/game/progress';
import { residentStage, talkTo } from '../src/game/residents';
import { LEVEL_ORDER } from '../src/level';
import { oldSheetValley } from '../src/level/oldSheetValley';
import { patchShop } from '../src/level/patchShop';

/* H01 §17.7, §18.11: residents and errands, without rendering. */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, s: number) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, idle);
};
const kid = oldSheetValley.residents![0];
const patcher = patchShop.residents![0];

function standBy(g: Game, x: number, y: number) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.05);
}
function talk(g: Game, id: string) {
  const it = g.interactions().find((i) => i.id === 'resident' && i.key === id);
  expect(it, `${id} in reach`).toBeTruthy();
  g.setFocus(it);
  expect(g.interact()).toBe(true);
  return g.state.talk!.line;
}

describe('residents: data', () => {
  it('the yellow-hat child wants the old button the 線團鼠 leaves (valley-mouse), not the pocket', () => {
    expect(kid.quest?.wants).toBe('valley-mouse');
    expect(oldSheetValley.critter?.id).toBe('valley-mouse');
    expect(oldSheetValley.critter?.doneText).toContain('舊鈕扣');
    const pocket = oldSheetValley.toggles!.find((t) => t.collect === 'valley-pocket')!;
    expect(pocket.doneText).not.toContain('鈕扣');
  });

  it('the patcher wants the tape measure left in the back workroom (shop-tape, H01 §18.13)', () => {
    expect(patcher.quest?.wants).toBe('shop-tape');
    expect(patchShop.toggles!.find((t) => t.collect === 'shop-tape')?.layer).toBe(1);
  });

  it('every errand asks for a real exploration item, and ids are unique', () => {
    const ids = new Set<string>();
    for (const L of LEVEL_ORDER)
      for (const r of L.residents ?? []) {
        expect(ids.has(r.id)).toBe(false);
        ids.add(r.id);
        if (!r.quest) continue;
        const w = r.quest.wants;
        const exists = L.critter?.id === w || (L.toggles ?? []).some((t) => t.collect === w);
        expect(exists, `${r.id} wants ${w}`).toBe(true);
      }
  });
});

describe('residents: errand states', () => {
  const has = (ids: string[]) => (id: string) => ids.includes(id);

  it('first meeting → under way → done (item kept) → thanks → after the main line', () => {
    let q: QuestState | undefined;
    let t = talkTo(kid, q, has([]), false);
    expect(t.line).toBe(kid.lines.first);
    q = t.quest;
    expect(q).toBe('met');
    t = talkTo(kid, q, has([]), false);
    expect(t).toEqual({ line: kid.lines.waiting });
    t = talkTo(kid, q, has(['valley-mouse']), false);
    expect(t).toEqual({ line: kid.lines.done, quest: 'done' });
    q = t.quest;
    expect(talkTo(kid, q, has(['valley-mouse']), false).line).toBe(kid.lines.thanks);
    expect(talkTo(kid, q, has(['valley-mouse']), true).line).toBe(kid.lines.after);
  });

  it('found before ever talking: the first talk completes it', () => {
    const t = talkTo(patcher, undefined, has(['shop-tape']), false);
    expect(t).toEqual({ line: patcher.lines.already, quest: 'done' });
  });

  it('after the main line with the errand open, it can still be done', () => {
    expect(residentStage(kid, 'met', has([]), true)).toBe('waiting');
    expect(residentStage(kid, 'met', has(['valley-mouse']), true)).toBe('ready');
  });
});

describe('residents in play', () => {
  it('F talks only when nothing more important is in reach; the errand is stored once', () => {
    const g = new Game(oldSheetValley);
    const stored: [string, QuestState][] = [];
    g.onQuest = (id, s) => stored.push([id, s]);
    standBy(g, kid.at.x, kid.at.y);
    expect(g.focus?.id).toBe('resident');
    expect(talk(g, 'valley-kid')).toBe(kid.lines.first);
    expect(talk(g, 'valley-kid')).toBe(kid.lines.waiting);
    g.state.critter.found = true; // caught the 線團鼠 this run: it left the button
    expect(talk(g, 'valley-kid')).toBe(kid.lines.done);
    expect(stored).toEqual([['valley-kid', 'met'], ['valley-kid', 'done']]);
    expect(g.hasFound('valley-mouse')).toBe(true); // not taken away
    // Done: the child walks to the flag.
    expect(g.residentX(kid)).toBe(kid.doneMoveTo);
  });

  it('errands carry across levels and reloads (quests come from the save)', () => {
    const g = new Game(oldSheetValley);
    g.quests = { 'valley-kid': 'done', 'shop-patcher': 'met' };
    g.finishedBefore = true;
    standBy(g, kid.doneMoveTo!, kid.at.y);
    expect(talk(g, 'valley-kid')).toBe(kid.lines.after);
    const g2 = new Game(patchShop);
    g2.quests = { 'shop-patcher': 'met' };
    g2.known = new Set(['shop-tape']);
    standBy(g2, g2.residentX(patcher), patcher.at.y);
    expect(talk(g2, 'shop-patcher')).toBe(patcher.lines.done);
    expect(g2.quests['shop-patcher']).toBe('done');
  });

  it('the patcher stands where the patcher model stands, and moves with it to the rack', () => {
    const g = new Game(patchShop);
    expect(g.residentX(patcher)).toBe(patchShop.patcher!.at.x);
    g.state.latched = true;
    expect(g.residentX(patcher)).toBe(patchShop.patcher!.after!.moveTo);
  });

  it('a resident never takes F from a mechanism in the same spot', () => {
    // Errand done, the child stands by the flag at the bridge head, inside the flap's reach.
    const g = new Game(oldSheetValley);
    g.quests = { 'valley-kid': 'done' };
    standBy(g, kid.doneMoveTo!, kid.at.y);
    const ids = g.interactions().map((i) => i.id);
    expect(ids).toEqual(['cover', 'resident']);
    expect(g.focus?.id).toBe('cover');
    expect(g.interact()).toBe(true);
    expect(g.state.flipped).toBe(true);
    expect(g.state.talk).toBeNull();
  });

  it('zero errands: no resident appears in any win condition (quests do not change mechanisms)', () => {
    for (const L of LEVEL_ORDER) {
      if (!L.residents) continue;
      const a = new Game(L);
      const b = new Game(L);
      b.quests = Object.fromEntries(L.residents.map((r) => [r.id, 'done' as const]));
      tick(a, 0.5);
      tick(b, 0.5);
      const strip = (g: Game) => JSON.stringify({ ...g.state, talk: null });
      expect(strip(b)).toBe(strip(a));
    }
  });
});
