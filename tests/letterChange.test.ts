import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { LETTERS } from '../src/game/letters';
import { LEVEL_ORDER } from '../src/level';
import { LetterBasket, LetterChange } from '../src/render/letters';

/* What a delivered letter leaves behind (H01 §18.42). Every level must build, letter or not. */
describe('letter changes in the scene', () => {
  it('build in every level: hidden before, there at once on a revisit, unrolled on delivery', () => {
    let changes = 0;
    for (const L of LEVEL_ORDER) {
      const root = new THREE.Group();
      new LetterBasket(L, root);
      const view = new LetterChange(L, root);
      const node = root.children.find((c) => c.name.endsWith('_change'));
      const letter = LETTERS.find((l) => L.residents?.some((r) => r.id === l.to));
      expect(!!node, L.id).toBe(!!letter);
      if (!node || !letter) continue;
      changes++;
      const g = new Game(L);
      view.update(g, 0.1);
      expect(node.visible).toBe(false);
      g.quests = { [letter.id]: 'met' };
      view.update(g, 0.1);
      expect(node.visible).toBe(false);
      g.quests = { [letter.id]: 'done' };
      view.update(g, 0.1);
      expect(node.visible).toBe(true);
      expect(node.scale.y).toBeLessThan(0.6);
      for (let i = 0; i < 12; i++) view.update(g, 0.1);
      expect(node.scale.y).toBe(1);

      const again = new THREE.Group();
      new LetterChange(L, again).update(g, 0.016);
      expect(again.children[0].scale.y).toBe(1);
      again.traverse((o) => {
        const p = (o as THREE.Mesh).geometry?.attributes.position;
        if (p) expect(Array.from(p.array).every(Number.isFinite)).toBe(true);
      });
    }
    expect(changes).toBe(3);
  });
});
