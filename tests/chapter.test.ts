import { beforeEach, describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { loadProgress, record } from '../src/game/progress';
import { patchShop } from '../src/level/patchShop';
import { patchworkPlaza } from '../src/level/patchworkPlaza';

/** Minimal localStorage for the node test environment. */
function installStorage() {
  const data = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    length: 0,
  };
}

describe('第一章 · progress', () => {
  beforeEach(installStorage);

  it('records each id once and survives a reload', () => {
    expect(record('found', 'shop-sample')).toBe(true);
    expect(record('found', 'shop-sample')).toBe(false);
    expect(record('levels', 'patch-shop')).toBe(true);
    // v3.24 added lastLevel, quests, checkpoints and seen (tests/save.test.ts); these two are unchanged.
    expect(loadProgress()).toMatchObject({ levels: ['patch-shop'], found: ['shop-sample'], seen: [] });
  });

  it('broken stored data falls back to empty progress', () => {
    localStorage.setItem('patchwork-valley.progress.v1', '{not json');
    expect(loadProgress()).toEqual({ levels: [], found: [], lastLevel: null, lastViewed: null, quests: {}, checkpoints: {}, seen: [] });
  });
});

describe('第一章 · hint escalation and 補丁匠', () => {
  it('counts failed F presses on the same thing and clears on success', () => {
    const g = new Game(patchShop);
    const R = patchShop.rack!;
    g.state.player.x = R.check.x;
    g.state.player.y = R.check.y;
    expect(g.interact()).toBe(false); // rack not at the top
    expect(g.interact()).toBe(false);
    expect(g.state.fails).toBe(2);
    g.thread('upper');
    g.adjustTension(0.2);
    g.adjustTension(0.2);
    for (let i = 0; i < 120; i++) g.update(1 / 120, { move: 0, jump: false });
    g.state.player.x = R.check.x;
    g.state.player.y = R.check.y;
    g.state.player.grounded = true;
    expect(g.interact()).toBe(true);
    expect(g.state.fails).toBe(0);
    expect(g.patcherAfter).toBe(true); // workshop patcher moves on once the rack is latched
  });

  it('the plaza patcher keeps the first line until the basket is received', () => {
    const g = new Game(patchworkPlaza);
    expect(g.patcherAfter).toBe(false);
    g.state.won = true;
    expect(g.patcherAfter).toBe(true);
  });
});
