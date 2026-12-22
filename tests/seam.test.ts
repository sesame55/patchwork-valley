import { describe, expect, it } from 'vitest';
import { DOORS } from '../src/game/doors';
import { LEVELS, LEVEL_ORDER } from '../src/level';
import { arrivalLine, seamFor } from '../src/ui/seam';

/* Walking on to the next station (H01 §18.43). */
const at = (id: string) => LEVEL_ORDER.findIndex((L) => L.id === id);
const door = (id: string) => DOORS.find((d) => d.id === id)!;

describe('the seam between stations', () => {
  it('both sides of every door turn opposite ways, so the direction you hold always leads inwards', () => {
    for (const d of DOORS) expect(door(d.to.door).dir, d.id).toBe(-d.dir);
  });

  it('the patch reads left to right as you walk, with the target marked', () => {
    for (const d of DOORS) {
      const s = seamFor(d);
      const here = LEVELS[d.level].name;
      const there = LEVELS[d.to.level].name;
      expect(s.dir).toBe(d.dir);
      expect(s.html.indexOf(d.dir === 1 ? here : there)).toBeLessThan(s.html.indexOf(d.dir === 1 ? there : here));
      expect(s.html).toMatch(new RegExp(`class="to"><b>0${at(d.to.level) + 1}</b>${there}`));
      expect(s.goal).toContain(there);
    }
  });

  it('says 回到 only when going back', () => {
    for (const d of DOORS) {
      const line = arrivalLine(door(d.to.door));
      const back = at(d.to.level) < at(d.level);
      expect(line, d.id).toContain((back ? '回到' : '走到') + LEVELS[d.to.level].name);
    }
  });
});
