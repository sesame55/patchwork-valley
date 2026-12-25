import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Game } from '../src/game/game';
import { LEVELS } from '../src/level';
import { CATCH, basketFile, caught } from '../src/render/basketTrail';
import { extraModels } from '../src/render/extras';

/* The basket goes from hand to hand (H01 §18.60–18.61). */
describe('the basket on its way', () => {
  it('07: out of the chute, held a moment, then onto the tray and never through the rack', () => {
    const SO = LEVELS['inverted-post'].sorter!;
    const R = LEVELS['inverted-post'].rack!;
    const tray = new Vector3(SO.tray.x, SO.tray.y + 0.05, -0.55);
    expect(caught(0, tray).y).toBeGreaterThan(4);
    const held = caught(CATCH.SWING[0] - 0.1, tray);
    expect(held.x).toBeLessThan(1);
    expect(caught(CATCH.SWING[1], tray).distanceTo(tray)).toBeLessThan(1e-6);
    for (let t = CATCH.SWING[0]; t < CATCH.SWING[1]; t += 0.02) {
      const p = caught(t, tray);
      if (p.x > R.minX && p.x < R.maxX) expect(p.y).toBeGreaterThan(R.restY + 0.39);
    }
  });

  it('06: the dyer calls out as it is sent, heard from across the vat', () => {
    const L = LEVELS['bellows-dyehouse'];
    const g = new Game(L);
    const send = L.toggles!.find((t) => t.wins)!;
    g.callOut(send.receiver!.id, send.receiver!.line);
    expect(L.residents!.some((r) => r.id === g.state.talk!.id)).toBe(true);
    expect(g.state.talk!.far).toBe(true);
  });

  it('07: the postman names the child as it goes through the door', () => {
    const g = new Game(LEVELS['inverted-post']);
    g.state.sorter.basket = 'down';
    g.state.sorter.t = 0.99;
    for (let i = 0; i < 20; i++) g.update(1 / 60, { dir: 0 } as never);
    expect(g.state.sorter.basket).toBe('delivered');
    expect(g.state.talk).toMatchObject({ id: 'post-carrier', far: true });
    expect(g.state.talk!.line).toContain('孩子');
    expect(LEVELS['inverted-post'].residents!.some((r) => r.id === 'post-carrier')).toBe(true);
  });

  it('08 fetches the basket it borrows; the others do not', () => {
    expect(extraModels(LEVELS['quilt-reverse'])).toContain(basketFile('quilt-reverse'));
    expect(basketFile('inverted-post')).toBeUndefined();
  });
});
