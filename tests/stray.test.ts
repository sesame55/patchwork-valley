import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { CARRIER, LETTERS } from '../src/game/letters';
import type { QuestState } from '../src/game/progress';
import { applyRepaired } from '../src/game/save';
import { BLANK, SLOTS, STRAY, STRAYS, held, onShift, strayWaiting } from '../src/game/stray';
import { invertedPost as L } from '../src/level/invertedPost';

/* 沒有地址的信, part 1: sorting for the sleeping postman (H01 §18.52, §18.62). */

const DT = 1 / 120;
const tick = (g: Game, s: number, input: Input = { move: 0, jump: false }) => {
  for (let i = 0; i < Math.round(s / DT); i++) g.update(DT, input);
};
type Save = { quests: Record<string, QuestState>; found: Set<string> };
const three = (): Save => ({ quests: Object.fromEntries(LETTERS.map((l) => [l.id, 'done' as const])), found: new Set() });
function visit(sv: Save): Game {
  const g = new Game(L);
  g.known = sv.found;
  g.quests = { ...sv.quests };
  g.finishedBefore = true;
  g.onQuest = (q, s) => (sv.quests[q] = s);
  g.afterReset = applyRepaired;
  g.reset();
  return g;
}
const put = (g: Game, x: number, y: number, layer: 0 | 1 = 0) => {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  g.state.layer = layer;
  tick(g, 0.05);
};
const press = (g: Game, key: string, ok = true) => {
  const it = g.interactions().find((i) => i.key === key);
  expect(it, key).toBeTruthy();
  g.setFocus(it);
  expect(g.interact()).toBe(ok);
};
const SO = L.sorter!;
const R = L.reel!;
const wakeUp = (g: Game) => {
  put(g, -2.5, 2.5);
  press(g, CARRIER);
};
/** Turn the latched disc over to the other side with the body line, as a player would. */
const turn = (g: Game, way: 'up' | 'down') => {
  put(g, R.check.x, R.check.y);
  g.setFocus(g.interactions().find((i) => i.id === 'reelCheck'));
  expect(g.interact()).toBe(true); // let the disc go
  tick(g, 0.6);
  put(g, R.handle.x, R.handle.y);
  g.setFocus(g.interactions().find((i) => i.id === 'hook'));
  expect(g.interact()).toBe(true);
  const pad = way === 'up' ? R.padBack! : R.pad;
  put(g, (pad.minX + pad.maxX) / 2, pad.y);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  put(g, R.check.x, R.check.y);
  g.setFocus(g.interactions().find((i) => i.id === 'reelCheck'));
  expect(g.interact()).toBe(true);
  g.cut();
  tick(g, 0.6);
};
const post = (g: Game) => {
  put(g, SO.tray.x, SO.tray.y);
  press(g, 'send');
};
const file = (g: Game, id: string, slot: string) => {
  const s = SLOTS.find((x) => x.id === slot)!;
  put(g, s.x, s.y, 1);
  press(g, `${slot}:${id}`);
};

describe('stray letters: data', () => {
  it('four have a home among the seven slots, three have none, and each slot takes one at most', () => {
    const homes = STRAYS.filter((l) => l.slot).map((l) => l.slot!);
    expect(homes.length).toBe(4);
    expect(new Set(homes).size).toBe(4);
    for (const h of homes) expect(SLOTS.some((s) => s.id === h)).toBe(true);
    expect(LETTERS.some((l) => l.id.startsWith('stray'))).toBe(false);
  });

  it('every slot stands on the hall’s floor or stairs, clear of both doors and the empty slot', () => {
    const B = L.backLayer!;
    for (const s of SLOTS) {
      const on = B.solids.find((b) => s.x - 0.1 >= b.minX && s.x + 0.1 <= b.maxX);
      expect(on?.top, s.id).toBeCloseTo(s.y, 2);
      for (const d of [B.portal, ...B.portals!]) expect(Math.abs(d.x - s.x)).toBeGreaterThan(d.reach + 0.15);
      const own = L.toggles!.find((t) => t.id === 'slotTag')!.spot;
      expect(Math.abs(own.x - s.x)).toBeGreaterThan(own.radius + 0.15);
    }
  });
});

describe('stray letters: when', () => {
  it('only on a revisit with all three letters delivered', () => {
    const sv = three();
    expect(strayWaiting(true, sv.quests)).toBe(true);
    expect(strayWaiting(false, sv.quests)).toBe(false);
    expect(guidance(visit(sv)).title).toContain('睡著');
    delete sv.quests[LETTERS[0].id];
    expect(guidance(visit(sv)).title).not.toContain('睡著');
    // Playing it again from scratch: nothing until it is won.
    const again = new Game(L);
    again.quests = three().quests;
    again.finishedBefore = true;
    expect(guidance(again).title).not.toContain('睡著');
  });

  it('leaves the practice bag alone until the shift is taken on', () => {
    const g = visit(three());
    expect(g.practiceOffered).toBe(true);
    wakeUp(g);
    expect(onShift(g)).toBe(true);
    expect(g.practiceOffered).toBe(false);
  });
});

describe('stray letters: the shift', () => {
  it('plays through: lower sack, turn the disc, upper sack with its postmark, four slots, wake him', () => {
    const sv = three();
    const g = visit(sv);
    wakeUp(g);
    // The disc already points down after the win.
    post(g);
    expect(g.interactions().find((i) => i.key === 'send')?.ready ?? false).toBe(false);
    tick(g, SO.dropSeconds + 0.1);
    put(g, SO.door.x, SO.door.y);
    press(g, 'sack-down');
    expect(held(g).length).toBe(3);
    // The other sack will not go the same way.
    put(g, SO.tray.x, SO.tray.y);
    press(g, 'send', false);
    expect(g.state.notice).toContain('左邊腳墊');
    turn(g, 'up');
    post(g);
    tick(g, SO.loopSeconds + 0.1);
    expect(g.state.sorter.postmark).toBe(true);
    press(g, 'sack-up');
    expect(held(g).length).toBe(7);
    // Nobody's letter, three wrong slots.
    for (const s of ['slot-07', 'slot-06', 'slot-05']) file(g, 'stray-bridge', s);
    expect(g.state.notice).toContain('本來就沒有格子');
    // A wrong try keeps it and says more the second time.
    file(g, 'stray-oil', 'slot-04');
    const first = g.state.notice;
    file(g, 'stray-oil', 'slot-03');
    expect(g.state.notice).not.toBe(first);
    expect(g.quests['stray-oil']).toBe('met');
    for (const l of STRAYS) if (l.slot) file(g, l.id, l.slot);
    expect(guidance(g).text).toContain('叫醒');
    wakeUp(g);
    expect(sv.quests[STRAY]).toBe('done');
    expect(sv.quests[BLANK]).toBe('met');
    expect(held(g).map((l) => l.id).sort()).toEqual(['stray-bridge', 'stray-button', 'stray-indigo']);
    expect(g.state.talk!.line).toContain('給我的');
    expect(guidance(g).title).not.toContain('代班');
  });

  it('nothing is lost: R or a reload puts an unopened sack back on the tray and keeps the letters', () => {
    const sv = three();
    let g = visit(sv);
    wakeUp(g);
    post(g);
    tick(g, 0.5);
    g.reset();
    put(g, SO.tray.x, SO.tray.y);
    post(g);
    tick(g, SO.dropSeconds + 0.1);
    put(g, SO.door.x, SO.door.y);
    press(g, 'sack-down');
    file(g, 'stray-wax', 'slot-05');
    g = visit(sv);
    expect(held(g).length).toBe(2);
    expect(sv.quests['stray-wax']).toBe('done');
    put(g, SO.door.x, SO.door.y);
    expect(g.interactions().some((i) => i.key === 'sack-down')).toBe(false);
  });

  it('asleep he only mumbles, and slots are out of reach from the front', () => {
    const g = visit(three());
    wakeUp(g);
    wakeUp(g);
    expect(g.quests[STRAY]).toBe('met');
    expect(g.state.talk!.line).toContain('呼');
    g.quests = { ...g.quests, 'stray-wax': 'met' };
    put(g, 1.1, 0.42, 0);
    expect(g.interactions().some((i) => i.key?.startsWith('slot'))).toBe(false);
  });
});
