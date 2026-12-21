import { describe, expect, it } from 'vitest';
import { STORY_CARDS, STORY_SEEN, storyOnEntry } from '../src/ui/story';

/* H01 §17.6, §18.12: when the opening cards play by themselves. */

const fresh = {
  levelParam: false,
  firstLevel: true,
  arrival: false,
  entering: false,
  retry: false,
  storage: true,
  save: { seen: [] as string[], lastViewed: null as string | null, levels: [] as string[] },
};

describe('opening story cards', () => {
  it('three cards with the agreed lines', () => {
    expect(STORY_CARDS.map((c) => c.text)).toEqual([
      '我住在一張舊被單上。每戶人家，都縫過這條路。',
      '師傅出門補橋那天，把最後一卷紅線繞在我身上。',
      '窗裡的燈還沒亮。我想沿著他的針腳，去找他。',
    ]);
  });

  it('play on a true first entry from the home page', () => {
    expect(storyOnEntry(fresh)).toBe(true);
  });

  it('never when the level was picked directly, or arrived at by door, next-level or retry', () => {
    expect(storyOnEntry({ ...fresh, levelParam: true })).toBe(false);
    expect(storyOnEntry({ ...fresh, firstLevel: false, levelParam: true })).toBe(false);
    expect(storyOnEntry({ ...fresh, arrival: true })).toBe(false);
    expect(storyOnEntry({ ...fresh, entering: true })).toBe(false);
    expect(storyOnEntry({ ...fresh, retry: true })).toBe(false);
  });

  it('only once: seen, an earlier visit, or finished levels stop them; so does missing storage', () => {
    expect(storyOnEntry({ ...fresh, save: { ...fresh.save, seen: [STORY_SEEN] } })).toBe(false);
    expect(storyOnEntry({ ...fresh, save: { ...fresh.save, lastViewed: 'laundry-lane' } })).toBe(false);
    expect(storyOnEntry({ ...fresh, save: { ...fresh.save, levels: ['old-sheet-valley'] } })).toBe(false);
    expect(storyOnEntry({ ...fresh, storage: false })).toBe(false);
  });
});
