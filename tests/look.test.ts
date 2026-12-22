import { describe, expect, it } from 'vitest';
import { LEVEL_ORDER } from '../src/level';
import { isGrain, LOOKS, lookFor, weaveHeight } from '../src/render/look';

/** RGBA pixels from a grey pattern. */
const pattern = (n: number, f: (x: number, y: number) => number) => {
  const px = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px.fill(f(x, y), (y * n + x) * 4, (y * n + x) * 4 + 4);
  return px;
};

describe('look (H01 §18.47)', () => {
  it('is a trial on level 4 only, and ?look=off turns it off', () => {
    expect(LEVEL_ORDER.filter((l) => lookFor(l.id, '')).map((l) => l.id)).toEqual(['patchwork-plaza']);
    expect(lookFor('patchwork-plaza', '?level=patchwork-plaza&look=off')).toBeUndefined();
  });

  it('tells wood grain from cloth, whichever way the grain runs', () => {
    const grain = (y: number, x: number) => 128 + 60 * Math.sin(y * 0.9 + 0.8 * Math.sin(x * 0.05));
    expect(isGrain(pattern(64, (x, y) => grain(y, x)), 64, 64)).toBe(true);
    expect(isGrain(pattern(64, (x, y) => grain(x, y)), 64, 64)).toBe(true);
    expect(isGrain(pattern(64, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? 200 : 90), 64, 64)).toBe(false);
    expect(isGrain(pattern(64, (x, y) => 128 + 40 * Math.sin((x + y) * 0.8)), 64, 64)).toBe(false);
  });

  it('weaves threads that repeat without a seam and stay in range', () => {
    for (let i = 0; i < 40; i++) {
      const v = i / 40;
      expect(weaveHeight(0.13, v)).toBeCloseTo(weaveHeight(1.13, v), 6);
      expect(weaveHeight(v, 0.4)).toBeCloseTo(weaveHeight(v, 1.4), 6);
      expect(weaveHeight(v, 0.4)).toBeGreaterThanOrEqual(0);
      expect(weaveHeight(v, 0.4)).toBeLessThanOrEqual(1.05);
    }
  });

  it('keeps haze behind everything the player can reach', () => {
    for (const l of LEVEL_ORDER) {
      const look = LOOKS[l.id];
      if (look) expect(look.haze.from).toBeLessThan(Math.min(l.depth?.back ?? 0, l.backLayer?.z ?? 0, l.delivery?.track.z ?? 0) - 0.5);
    }
  });
});
