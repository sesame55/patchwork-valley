import type { Resident } from '../level/types';
import type { QuestState } from './progress';

/**
 * Residents and errands (H01 §17.7, §18.11), without any rendering. The errand only moves forward
 * (new → met → done) and never takes the item; finding it before talking completes it on the first
 * talk. A level is cleared with no errands at all.
 */
export type ResidentStage = 'new' | 'waiting' | 'ready' | 'done' | 'after';

export function residentStage(
  r: Resident,
  quest: QuestState | undefined,
  has: (id: string) => boolean,
  finished: boolean,
): ResidentStage {
  if (!r.quest) return quest ? (finished ? 'after' : 'done') : 'new';
  if (quest === 'done') return finished ? 'after' : 'done';
  if (has(r.quest.wants)) return 'ready';
  return quest === 'met' ? 'waiting' : 'new';
}

/** One talk: the line said and the errand state to keep (undefined when it doesn't change). */
export function talkTo(
  r: Resident,
  quest: QuestState | undefined,
  has: (id: string) => boolean,
  finished: boolean,
): { line: string; quest?: QuestState } {
  const stage = residentStage(r, quest, has, finished);
  switch (stage) {
    case 'new':
      return { line: r.lines.first, quest: 'met' };
    case 'waiting':
      return { line: r.lines.waiting ?? r.lines.first };
    case 'ready':
      return { line: (quest === 'met' ? r.lines.done : r.lines.already) ?? r.lines.thanks, quest: 'done' };
    case 'done':
      return { line: r.lines.thanks };
    case 'after':
      return { line: r.lines.after };
  }
}

/** The action shown on the selection tag. */
export function talkLabel(r: Resident, stage: ResidentStage): string {
  return stage === 'ready' ? `說說找到的${r.quest?.itemName ?? '東西'}` : stage === 'new' ? '打招呼' : '說話';
}
