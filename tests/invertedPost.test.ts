import { describe, expect, it } from 'vitest';
import { Game, type Input } from '../src/game/game';
import { LEVEL_ORDER, nextLevel } from '../src/level';
import { bellowsDyehouse } from '../src/level/bellowsDyehouse';
import { invertedPost as L } from '../src/level/invertedPost';

/*
 * Level 7 · 倒掛郵局: the two-sided body line on the sorting disc, the basket rack, the upper loop
 * (postmark once) and the lower outlet (door opens). Written without running: the user has another
 * AI run verification.
 */

const DT = 1 / 120;
const idle: Input = { move: 0, jump: false };
const tick = (g: Game, seconds: number, input: Input = idle) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, input);
};
/** Put the actor down at a spot (tests only), then let it settle. */
function place(g: Game, x: number, y: number) {
  Object.assign(g.state.player, { x, y, vx: 0, vy: 0, grounded: true, onCloth: false });
  tick(g, 0.2);
}
const R = L.reel!;
const SO = L.sorter!;
const FLOOR = R.handle.y;
const mid = (p: { minX: number; maxX: number }) => (p.minX + p.maxX) / 2;

function hook(g: Game) {
  place(g, R.handle.x, FLOOR);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.hooked).toBe(true);
}
/** Hook, pull one tooth from the given pad, latch at the check. */
function setDisc(g: Game, side: 'back' | 'front') {
  hook(g);
  const pad = side === 'front' ? R.pad : R.padBack!;
  place(g, mid(pad), FLOOR);
  expect(g.adjustTension(0.2)).toBe(true);
  tick(g, 0.6);
  place(g, R.check.x, FLOOR);
  expect(g.interact()).toBe(true);
  expect(g.state.reel.latched).toBe(true);
}
function sendBasket(g: Game) {
  place(g, SO.tray.x, SO.tray.y);
  return g.interact();
}

describe('倒掛郵局 · level order', () => {
  it('follows the dyehouse', () => {
    expect(LEVEL_ORDER.indexOf(L)).toBe(6);
    expect(nextLevel(bellowsDyehouse)).toBe(L);
  });
});

describe('倒掛郵局 · sorting disc (two-sided body line)', () => {
  it('right pad turns it toward the lower outlet, left pad toward the upper one', () => {
    const g = new Game(L);
    hook(g);
    place(g, mid(R.pad), FLOOR);
    expect(g.adjustTension(0.2)).toBe(true);
    expect(g.state.reel.teeth).toBe(1);
    tick(g, 0.6);
    // Switching sides needs the middle first.
    place(g, mid(R.padBack!), FLOOR);
    expect(g.adjustTension(0.2)).toBe(false);
    expect(g.state.reel.teeth).toBe(1);
    expect(g.adjustTension(-0.2)).toBe(true);
    expect(g.state.reel.teeth).toBe(0);
    tick(g, 0.6);
    expect(g.adjustTension(0.2)).toBe(true);
    expect(g.state.reel.teeth).toBe(-1);
  });

  it('latches at either end, and X keeps a latched disc where it is', () => {
    const g = new Game(L);
    setDisc(g, 'back');
    expect(g.cut()).toBe(true);
    expect(g.state.reel.hooked).toBe(false);
    expect(g.state.reel.teeth).toBe(-1);
    expect(g.state.reel.latched).toBe(true);
  });

  it('an unlatched disc goes back to the middle when the line is wound back', () => {
    const g = new Game(L);
    hook(g);
    place(g, mid(R.pad), FLOOR);
    g.adjustTension(0.2);
    tick(g, 0.6);
    g.cut();
    expect(g.state.reel.teeth).toBe(0);
  });
});

describe('倒掛郵局 · sending the basket', () => {
  it('needs both the rack and the disc latched', () => {
    const g = new Game(L);
    expect(sendBasket(g)).toBe(false);
    g.state.latched = true;
    expect(sendBasket(g)).toBe(false);
    setDisc(g, 'front');
    g.cut();
    expect(sendBasket(g)).toBe(true);
    expect(g.state.sorter.basket).toBe('down');
  });

  it('the upper outlet loops back to the tray; the postmark comes only once', () => {
    const g = new Game(L);
    g.state.latched = true;
    setDisc(g, 'back');
    g.cut();
    expect(sendBasket(g)).toBe(true);
    expect(g.state.sorter.basket).toBe('loop');
    // The disc can't be let go while the basket rides it.
    place(g, R.check.x, FLOOR);
    expect(g.interact()).toBe(false);
    tick(g, SO.loopSeconds + 0.5);
    expect(g.state.sorter).toMatchObject({ basket: 'tray', loops: 1, postmark: true });
    expect(g.state.unlocked).toBe(false);
    // Wrong route again: back to the tray, still one postmark.
    expect(sendBasket(g)).toBe(true);
    tick(g, SO.loopSeconds + 0.5);
    expect(g.state.sorter).toMatchObject({ basket: 'tray', loops: 2, postmark: true });
  });

  it('after a loop, unlatch and choose the lower outlet: the door opens and the exit wins', () => {
    const g = new Game(L);
    g.state.latched = true;
    setDisc(g, 'back');
    g.cut();
    sendBasket(g);
    tick(g, SO.loopSeconds + 0.5);
    // Unlatch without the line: the disc falls back to the middle.
    place(g, R.check.x, FLOOR);
    expect(g.interact()).toBe(true);
    expect(g.state.reel).toMatchObject({ latched: false, teeth: 0 });
    setDisc(g, 'front');
    g.cut();
    expect(sendBasket(g)).toBe(true);
    tick(g, SO.dropSeconds + 0.5);
    expect(g.state.sorter.basket).toBe('delivered');
    expect(g.state.unlocked).toBe(true);
    // No second send once delivered.
    place(g, SO.tray.x, SO.tray.y);
    expect(g.interactions().some((i) => i.id === 'place')).toBe(false);
    place(g, L.exit.x - 0.6, L.exit.y);
    for (let t = 0; t < 3 && !g.state.won; t += DT) g.update(DT, { move: 1, jump: false });
    expect(g.state.won).toBe(true);
  });

  it('a latched rack stays up when the bridge is cut', () => {
    const g = new Game(L);
    g.state.latched = true;
    g.thread('upper');
    tick(g, 1);
    g.cut();
    tick(g, 1);
    expect(g.rackTarget()).toBe(1);
  });

  it('R puts the basket back on the tray and clears both latches', () => {
    const g = new Game(L);
    g.state.latched = true;
    setDisc(g, 'front');
    g.cut();
    sendBasket(g);
    g.reset();
    expect(g.state.sorter).toMatchObject({ basket: 'tray', loops: 0, postmark: false });
    expect(g.state.latched).toBe(false);
    expect(g.state.reel.latched).toBe(false);
  });
});

describe('倒掛郵局 · a quick second press (H01 §18.24 item 1)', () => {
  const S = R.texts!.sides!;
  for (const [side, pad, teeth, text] of [
    ['front (lower outlet)', R.pad, 1, S.front],
    ['back (upper outlet)', R.padBack!, -1, S.back],
  ] as const) {
    it(`${side}: a queued press that only meets the limit keeps the first tooth's line`, () => {
      const g = new Game(L);
      hook(g);
      place(g, mid(pad), FLOOR);
      expect(g.adjustTension(0.2)).toBe(true);
      expect(g.adjustTension(0.2)).toBe(false); // kept for when the tooth lands
      tick(g, 0.8);
      expect(g.state.reel.teeth).toBe(teeth);
      expect(g.reelQueued).toBe(0);
      expect(g.state.notice).toBe(text);
      // Pressed on its own at the limit, it still answers.
      expect(g.adjustTension(0.2)).toBe(false);
      expect(g.state.notice).toBe(R.texts!.full);
    });
  }

  it('a queued press the other way still eases back to the middle', () => {
    const g = new Game(L);
    hook(g);
    place(g, mid(R.pad), FLOOR);
    expect(g.adjustTension(0.2)).toBe(true);
    expect(g.adjustTension(-0.2)).toBe(false);
    tick(g, 1.2);
    expect(g.state.reel.teeth).toBe(0);
    expect(g.state.notice).toBe(S.middle);
  });

  it('X and R drop a kept press', () => {
    const g = new Game(L);
    hook(g);
    place(g, mid(R.pad), FLOOR);
    g.adjustTension(0.2);
    g.adjustTension(-0.2);
    expect(g.cut()).toBe(true);
    tick(g, 1);
    expect(g.reelQueued).toBe(0);
    expect(g.state.reel.teeth).toBe(0);

    const g2 = new Game(L);
    hook(g2);
    place(g2, mid(R.pad), FLOOR);
    g2.adjustTension(0.2);
    g2.adjustTension(-0.2);
    g2.reset();
    expect(g2.reelQueued).toBe(0);
    tick(g2, 1);
    expect(g2.state.reel.teeth).toBe(0);
  });
});
