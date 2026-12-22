import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/render/riverFold.css', () => ({}));
import { FILM, basketAt, turning, walked } from '../src/render/riverFold';

/* The 04 → 05 film's timing (H01 §18.35). */
const times = Array.from({ length: 661 }, (_, i) => (i / 660) * FILM);

describe('river film timing', () => {
  it('the walker never steps back or jumps, and ends standing on the dock', () => {
    for (let i = 1; i < times.length; i++) {
      const d = walked(times[i]) - walked(times[i - 1]);
      expect(d).toBeGreaterThanOrEqual(-1e-9);
      expect(d).toBeLessThan(0.005);
    }
    expect(walked(0)).toBeCloseTo(-0.178);
    expect(walked(5.6)).toBeCloseTo(1.246);
    expect(walked(FILM)).toBeCloseTo(1.246);
  });

  it('the basket leads all the way, never passes back through the walker, and waits beside them', () => {
    for (const t of times) expect(basketAt(t)).toBeGreaterThan(walked(t) + 0.08);
    expect(basketAt(FILM) - walked(FILM)).toBeLessThan(0.15);
  });

  it('the turn over the edge starts and ends level', () => {
    expect(turning(0)).toBe(0);
    expect(turning(3)).toBeCloseTo(1);
    expect(turning(4.3)).toBe(0);
  });
});
