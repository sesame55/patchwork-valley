import { describe, expect, it } from 'vitest';
import { FX_STEPS, fxMode, fxStep } from '../src/render/fx';

describe('looks to try out (H01 §18.54)', () => {
  it('is off without ?fx, so the normal game is drawn as before', () => {
    expect(fxMode('')).toBeNull();
    expect(fxMode('?level=return-ferry&look=off')).toBeNull();
  });

  it('reads one, both or none from the address', () => {
    const both = { glow: true, print: true };
    expect(fxMode('?fx')).toEqual(both);
    expect(fxMode('?fx=glow,print')).toEqual(both);
    expect(fxMode('?fx=nonsense')).toEqual(both);
    expect(fxMode('?fx=glow')).toEqual({ glow: true, print: false });
    expect(fxMode('?fx=print')).toEqual({ glow: false, print: true });
    expect(fxMode('?fx=none')).toEqual({ glow: false, print: false });
  });

  it('the button walks through all four and the address brings each back', () => {
    FX_STEPS.forEach((s, i) => {
      expect(fxStep(s.mode)).toBe(i);
      expect(fxMode(`?fx=${s.value}`)).toEqual(s.mode);
    });
  });
});
