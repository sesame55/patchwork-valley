import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { applyRepaired } from '../src/game/save';
import { LEVELS, LEVEL_ORDER } from '../src/level';

/* What a mended level says when it is opened again (H01 §18.36). */
const revisit = (id: string) => {
  const g = new Game(LEVELS[id]);
  g.afterReset = applyRepaired;
  g.reset();
  return g;
};

describe('revisiting a mended level', () => {
  it('says what R really does, and shows every step done', () => {
    for (const L of LEVEL_ORDER) {
      const guide = guidance(revisit(L.id));
      expect(guide.text, L.id).not.toContain('重新開始');
      expect(guide.done?.every(Boolean) ?? true, L.id).toBe(true);
    }
    expect(guidance(revisit('patch-shop')).text).toContain('按 R 回到入口');
  });

  it('a first clear still restarts with R', () => {
    const g = new Game(LEVELS['patch-shop']);
    g.state.won = true;
    expect(guidance(g).text).toContain('按 R 重新開始');
  });

  it('06: the guide post is quiet until the line is in hand', () => {
    const g = revisit('bellows-dyehouse');
    const post = g.level.reel!.post!.spot;
    Object.assign(g.state.player, { x: post.x, y: post.y, grounded: true });
    expect(g.interactions().some((i) => i.id === 'post')).toBe(false);
    g.state.reel.hooked = true;
    expect(g.interactions().some((i) => i.id === 'post')).toBe(true);
  });
});
