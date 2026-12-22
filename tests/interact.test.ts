import { describe, expect, it } from 'vitest';
import { Game, KIND_TIER, interactionKey, type Input, type Interaction } from '../src/game/game';
import { LEVEL_ORDER } from '../src/level';
import { patchShop } from '../src/level/patchShop';
import { returnFerry } from '../src/level/returnFerry';

/* H01 §18.10: one list of interactables with kinds, tiers, Tab selection and F on the selection. */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
function place(g: Game, x: number, y: number) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.1);
}

/** A resident standing right where the player is (phase C plugs real ones in the same way). */
const chat = (g: Game, ran: string[]): (() => Interaction[]) => () => [
  {
    id: 'resident',
    kind: 'resident',
    key: 'test-kid',
    name: '戴黃帽的小孩',
    at: { x: g.state.player.x, y: g.state.player.y },
    label: '說話',
    ready: true,
    reason: '',
    distance: 0,
    run: () => (ran.push('kid'), true),
  },
];

describe('unified interactions', () => {
  it('everything in reach, in every level, has a kind, a name and a ring position', () => {
    for (const L of LEVEL_ORDER) {
      const g = new Game(L);
      const spots: { x: number; y: number }[] = [
        ...(L.toggles ?? []).map((t) => t.spot),
        ...(L.rack ? [L.rack.check] : []),
        ...(L.doorBar ? [L.doorBar] : []),
        ...(L.reel ? [L.reel.handle, L.reel.check, ...(L.reel.post ? [L.reel.post.spot] : [])] : []),
        ...(L.sorter ? [L.sorter.tray] : []),
        ...(L.ferry ? [L.ferry.bell, L.ferry.bellFar] : []),
        ...(L.ladders ?? []).map((l) => ({ x: l.x - l.dir * 0.1, y: l.y })),
      ];
      let seen = 0;
      for (const at of spots) {
        Object.assign(g.state.player, { x: at.x, y: at.y, vx: 0, vy: 0, grounded: true, onCloth: false });
        for (const it of g.interactions()) {
          seen++;
          expect(KIND_TIER[it.kind], `${L.id} ${it.id}`).toBeTypeOf('number');
          expect(it.name.length, `${L.id} ${it.id} name`).toBeGreaterThan(0);
          expect(Number.isFinite(it.at.x) && Number.isFinite(it.at.y), `${L.id} ${it.id} at`).toBe(true);
          expect(it.label.length).toBeGreaterThan(0);
        }
      }
      expect(seen, L.id).toBeGreaterThan(0);
    }
  });

  it('a resident never takes F from a mechanism in reach, even standing closer', () => {
    const g = new Game(patchShop);
    const ran: string[] = [];
    g.extraInteractions.push(chat(g, ran));
    place(g, patchShop.rack!.check.x + 0.2, patchShop.rack!.check.y);
    const all = g.interactions();
    expect(all.map((i) => i.id)).toEqual(['check', 'resident']);
    expect(g.focus?.id).toBe('check');
    g.interact(); // not ready: explains the rack, never opens the chat
    expect(ran).toEqual([]);
    expect(g.state.notice).toContain('止回扣');
  });

  it('Tab cycles through everything in reach and wraps; F acts on the selection', () => {
    const g = new Game(patchShop);
    const ran: string[] = [];
    g.extraInteractions.push(chat(g, ran));
    place(g, patchShop.rack!.check.x, patchShop.rack!.check.y);
    expect(g.focus?.id).toBe('check');
    expect(g.cycleFocus()?.id).toBe('resident');
    expect(g.focus?.id).toBe('resident');
    expect(g.interact()).toBe(true);
    expect(ran).toEqual(['kid']);
    expect(g.cycleFocus()?.id).toBe('check'); // wraps
    expect(g.focus?.id).toBe('check');
  });

  it('the selection is dropped once it is out of reach, and comes back to the default', () => {
    const g = new Game(patchShop);
    const ran: string[] = [];
    let here = true;
    g.extraInteractions.push(() => (here ? chat(g, ran)() : []));
    place(g, patchShop.rack!.check.x, patchShop.rack!.check.y);
    g.cycleFocus();
    expect(g.focus?.id).toBe('resident');
    here = false;
    expect(g.focus?.id).toBe('check');
    here = true;
    expect(g.focus?.id).toBe('resident'); // same key again: still the player's choice
  });

  it('a ladder foot offers F to climb, and F climbs like walking into it', () => {
    const L = returnFerry;
    const l = L.ladders![0];
    const g = new Game(L);
    place(g, l.x - l.dir * 0.1, l.y);
    const it = g.interactions().find((i) => i.id === 'ladder');
    expect(it?.kind).toBe('ladder');
    g.setFocus(it);
    expect(g.interact()).toBe(true);
    expect(g.state.climb).not.toBeNull();
  });

  it('nothing happens while the game is frozen (win card)', () => {
    const g = new Game(patchShop);
    const ran: string[] = [];
    g.extraInteractions.push(chat(g, ran));
    g.setFocus(g.interactions().find((i) => i.id === 'resident'));
    g.state.won = true;
    expect(g.frozen).toBe(true);
    expect(g.interact()).toBe(false);
    expect(ran).toEqual([]);
  });

  it('keys are stable and distinct per thing', () => {
    const g = new Game(patchShop);
    g.extraInteractions.push(chat(g, []));
    place(g, patchShop.rack!.check.x, patchShop.rack!.check.y);
    const keys = g.interactions().map(interactionKey);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
