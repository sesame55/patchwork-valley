import { describe, expect, it } from 'vitest';
import { LEVEL_ORDER } from '../src/level';
import { extraModels } from '../src/render/extras';
import { loadedShare, type ModelLoad } from '../src/render/models';
import { atMost } from '../src/ui/loading';

/* Shared model loader and loading screen (H01 §18.32). */

const MODELS = Object.keys(import.meta.glob('../public/assets/models/*.glb')).map((f) => f.replace('../public/assets/', ''));
const SOURCE = import.meta.glob<string>('../src/**/*.ts', { query: '?raw', import: 'default', eager: true });

describe('optional models of each level', () => {
  it.each(LEVEL_ORDER.map((L) => [L.id, L] as const))('%s lists files that exist', (_id, L) => {
    for (const f of extraModels(L)) expect(MODELS).toContain(f);
  });

  it('level 1 fetches its fold, tool, gate, child and pennant ahead', () => {
    expect(extraModels(LEVEL_ORDER[0]).sort()).toEqual(
      ['valley_flag', 'valley_fold', 'valley_gate', 'valley_kid', 'work_pinwheel'].map((n) => `models/${n}.glb`),
    );
  });

  it('level 4 has no file for its lane until the level data names one', () => {
    expect(extraModels(LEVEL_ORDER[3]).some((f) => f.includes('lane'))).toBe(false);
  });

  it('only models.ts creates a GLTF loader', () => {
    const users = Object.keys(SOURCE).filter((f) => SOURCE[f].includes('new GLTFLoader'));
    expect(users).toEqual(['../src/render/models.ts']);
  });
});

describe('progress', () => {
  const load = (part: number, bytes: number): ModelLoad => ({ file: 'x', state: 'loading', part, bytes, ms: 0 });
  it('weighs files by size and counts unknown ones as 1 MB', () => {
    expect(loadedShare([])).toBe(0);
    expect(loadedShare([load(1, 3e6), load(0, 1e6)])).toBeCloseTo(0.75);
    expect(loadedShare([load(1, 1e6), load(0, 0)])).toBeCloseTo(0.5);
  });

  it('stops waiting for optional models after the limit', async () => {
    const t = performance.now();
    await atMost(new Promise(() => {}), 30);
    expect(performance.now() - t).toBeLessThan(1000);
    await atMost(Promise.resolve(), 60000);
  });
});
