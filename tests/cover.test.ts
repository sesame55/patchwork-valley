import { describe, expect, it } from 'vitest';
import { COVER_CLEAR, Game } from '../src/game/game';
import { applyRepaired, capture, restore } from '../src/game/save';
import { LEVEL_ORDER } from '../src/level';

/* The low eyelet follows how far the cover has really swung, not the key press (H01 §18.28, §18.31). */

const DT = 1 / 120;
const step = (g: Game, n = 1) => {
  for (let i = 0; i < n; i++) g.update(DT, { move: 0, jump: false });
};
const covered = LEVEL_ORDER.filter((l) => l.cover);

/** Standing on the cover's first trigger, with whatever holds it shut (level 6: the bellows) done. */
function atCover(L: (typeof covered)[number]) {
  const g = new Game(L);
  const z = L.cover!.triggers[0];
  Object.assign(g.state.player, { x: (z.minX + z.maxX) / 2, y: z.y, vx: 0, vy: 0, grounded: true, onCloth: false });
  if (L.cover!.needsReelLatch) Object.assign(g.state.reel, { latched: true, teeth: L.reel!.teeth, anim: L.reel!.teeth });
  step(g);
  return g;
}
it('levels 1, 2, 4 and 6 have a cover', () => {
  expect(covered.map((l) => l.id)).toEqual(['old-sheet-valley', 'patch-shop', 'patchwork-plaza', 'bellows-dyehouse']);
});

describe.each(covered.map((L) => [L.id, L] as const))('cover of %s', (_id, L) => {
  it('pressing 2 all through the flip takes hold only once the eyelet shows', () => {
    const g = atCover(L);
    expect(g.lowerOpen).toBe(false);
    expect(g.flip()).toBe(true);
    expect(g.lowerOpen).toBe(false);
    expect(g.thread('lower')).toBe(false);
    expect(g.state.notice).toContain('還在翻開');
    let ticks = 0;
    while (!g.thread('lower')) {
      expect(g.state.anchor).toBe('hang');
      expect(g.state.flap).toBeLessThan(COVER_CLEAR);
      step(g);
      if (++ticks > 120) throw new Error('never opened');
    }
    expect(g.state.flap).toBeGreaterThanOrEqual(COVER_CLEAR);
    expect(ticks * DT).toBeLessThan(0.5); // a short wait, not a lock
  });

  it('is open at once after loading a flipped checkpoint or revisiting, and shut again after R', () => {
    const g = atCover(L);
    g.flip();
    step(g, 120);
    const c = capture(g)!;
    expect(c.flipped).toBe(true);
    const h = new Game(L);
    restore(h, c);
    expect(h.lowerOpen).toBe(true);
    h.reset();
    expect(h.lowerOpen).toBe(false);
    const r = new Game(L);
    applyRepaired(r);
    expect(r.lowerOpen).toBe(true);
  });
});

it('level 6: the lining stays shut, and the eyelet hidden, until the bellows are latched', () => {
  const L = covered.find((l) => l.id === 'bellows-dyehouse')!;
  const g = atCover(L);
  Object.assign(g.state.reel, { latched: false, teeth: 0, anim: 0 });
  expect(g.interact()).toBe(false);
  step(g, 120);
  expect(g.lowerOpen).toBe(false);
  expect(g.thread('lower')).toBe(false);
});
