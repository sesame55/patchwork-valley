import { describe, expect, it } from 'vitest';
import manifest from '../public/assets/manifest.json';
import { DOORS, doorAhead } from '../src/game/doors';
import { Game } from '../src/game/game';
import { applyRepaired } from '../src/game/save';
import { LEVELS, LEVEL_ORDER } from '../src/level';
import { lineAllows, stationFiles } from '../src/render/ahead';

/* Getting the next station ready (H01 §18.44). */
const ALL = new Set(LEVEL_ORDER.map((L) => L.id));
const FILES = Object.keys(import.meta.glob('../public/assets/**/*')).map((f) => f.replace('../public/assets/', ''));

describe('the next station, fetched ahead', () => {
  it('lists files that exist, scene and mechanisms first', () => {
    for (const L of LEVEL_ORDER) {
      const files = stationFiles(manifest, L);
      for (const f of files) expect(FILES, L.id).toContain(f);
      expect(new Set(files).size).toBe(files.length);
      const m = manifest.levels[L.id as keyof typeof manifest.levels] as { static?: string; props: string };
      expect(files.slice(0, 2)).toEqual([m.static ?? manifest.scene, m.props]);
    }
  });

  it('starts when walking towards a door, not when standing, leaving or far off', () => {
    for (const d of DOORS) {
      const g = new Game(LEVELS[d.level]);
      g.finishedBefore = true;
      g.afterReset = applyRepaired;
      g.reset();
      const p = g.state.player;
      const edge = d.dir === 1 ? d.zone.minX : d.zone.maxX;
      const at = (off: number, vx: number) => (Object.assign(p, { x: edge - d.dir * off, y: d.zone.y, vx }), doorAhead(g, ALL)?.id);
      expect(at(3, d.dir * 2), d.id).toBe(d.id);
      expect(at(3, 0)).toBeUndefined();
      expect(at(3, -d.dir * 2)).not.toBe(d.id);
      expect(at(7, d.dir * 2)).toBeUndefined();
      expect(doorAhead(g, new Set())).toBeUndefined();
    }
  });

  it('nothing before the exit opens on a first visit', () => {
    const g = new Game(LEVELS['old-sheet-valley']);
    Object.assign(g.state.player, { x: 4, y: 2.5, vx: 2 });
    expect(doorAhead(g, new Set())).toBeUndefined();
  });

  it('respects data saving and very slow lines', () => {
    expect(lineAllows(undefined)).toBe(true);
    expect(lineAllows({ effectiveType: '4g' })).toBe(true);
    expect(lineAllows({ effectiveType: '3g' })).toBe(true);
    expect(lineAllows({ effectiveType: 'slow-2g' })).toBe(false);
    expect(lineAllows({ saveData: true, effectiveType: '4g' })).toBe(false);
  });
});
