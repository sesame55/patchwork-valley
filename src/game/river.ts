import type { Game, Interaction } from './game';
import type { QuestState } from './progress';
import type { Resident } from '../level/types';
import { BLANK, STRAY, STRAYS, type StrayLetter } from './stray';

/**
 * 沒有地址的信, part 2: the river (H01 §18.52, §18.63). On a revisit to level 5 the three letters nobody
 * could place are set down as paper boats, one at each of three spots, then the blank one from
 * mid-river. Progress is the save's `quests`: a boat is 'met' in the bag and 'done' on the water; a used
 * spot is `stray-at-…` 'done'. The raft only stops mid-river for someone aboard with a boat to set down.
 */
export interface RiverSpot {
  id: 'right' | 'left' | 'raft';
  name: string;
  x: number;
  y: number;
  reach: number;
  /** Seconds on the red line, from here down to the water. */
  lower: number;
}
export const SPOTS: RiverSpot[] = [
  { id: 'right', name: '右邊的吊板', x: 0.85, y: 4.86, reach: 0.5, lower: 2.6 },
  { id: 'left', name: '左邊的吊板', x: -1.0, y: 5.1, reach: 0.5, lower: 2.6 },
  { id: 'raft', name: '渡筏', x: 0, y: 2, reach: 0.8, lower: 1.3 },
];
/** From the water below to its place among the far lights. */
export const DRIFT_SECONDS = 7;
/** The blank boat's ending: windows light one by one, then the words, then the raft goes on. */
export const FINALE = { SECONDS: 12, WINDOWS: [5, 9.5], WORDS: [7.4, 11.7] } as const;
export const FINALE_WORDS = '有些信不用寄到。有人放下它，就算送出去了。';

/** This visit only: boats still on their way, the raft's stop mid-river, the ending's clock (−1: not on). */
export interface RiverState {
  afloat: Record<string, { from: RiverSpot['id']; t: number }>;
  /** 'wait' is held mid-river; 'passed' has had its stop on this crossing. */
  stop: '' | 'wait' | 'passed';
  finale: number;
  /** Seeing the ending again from the book: what to put back afterwards. */
  back: { state: Pick<Game['state'], 'player' | 'ferry' | 'reel' | 'climb'>; afloat: RiverState['afloat'] } | null;
  /** The ferry's receiver has told about the lights this visit. */
  told: boolean;
}
export const freshRiver = (): RiverState => ({ afloat: {}, stop: '', finale: -1, back: null, told: false });

type Progress = { quests: Record<string, QuestState> };
const spotKey = (id: string) => `stray-at-${id}`;
export const boats = (g: Progress): StrayLetter[] =>
  g.quests[STRAY] === 'done' ? STRAYS.filter((l) => !l.slot && g.quests[l.id] === 'met') : [];
/** Something for the river is still in the bag (the city map marks the ferry). */
export const riverWaiting = (g: Progress): boolean => g.quests[STRAY] === 'done' && g.quests[BLANK] === 'met';
export const onWater = (g: Progress, id: string): boolean => g.quests[STRAY] === 'done' && g.quests[id] === 'done';
export const spotFree = (g: Progress, id: RiverSpot['id']): boolean => !g.quests[spotKey(id)];

const here = (g: Game): boolean => !!g.level.ferry && g.state.won && g.state.roaming && riverWaiting(g);
/** There is something to set down from mid-river: a boat if none was yet, or at last the blank one. */
const raftDue = (g: Game): boolean => here(g) && (boats(g).length === 0 || spotFree(g, 'raft'));
export const finaleOn = (g: Game): boolean => g.state.river.finale >= 0;

function aboard(g: Game): boolean {
  const F = g.level.ferry!;
  const p = g.state.player;
  return Math.abs(p.x - g.state.ferry.raftX) < F.width / 2 && p.y > F.top - 0.1 && p.y < F.top + 1.6;
}

/** The raft's next x on its way from `from`: held at the middle when it is due a stop. */
export function raftStop(g: Game, from: number, to: number): number {
  const r = g.state.river;
  if (r.stop === 'wait') return from;
  const mid = SPOTS[2].x;
  if (r.stop || (from - mid) * (to - mid) > 0 || from === mid || !raftDue(g) || !aboard(g)) return to;
  r.stop = 'wait';
  g.say(boats(g).length ? '渡筏在河中央停了下來，水聲很輕。這裡可以放下一艘小船。' : '渡筏在河中央停了下來。布袋裡只剩那張白紙摺的船。');
  return mid;
}

export function riverInteractions(g: Game): Interaction[] {
  if (!here(g) || finaleOn(g)) return [];
  const s = g.state;
  const p = s.player;
  if (!p.grounded || s.climb || s.reel.hooked) return [];
  const out: Interaction[] = [];
  const add = (key: string, name: string, label: string, at: { x: number; y: number }, distance: number, run: () => boolean) =>
    out.push({ id: 'letter', kind: 'delivery', key, name, at, label, ready: true, reason: '', distance, run });
  for (const spot of SPOTS) {
    if (Math.abs(p.x - spot.x) > spot.reach || Math.abs(p.y - spot.y) > 0.1) continue;
    if (spot.id === 'raft' && s.river.stop !== 'wait') continue;
    const d = Math.abs(p.x - spot.x);
    if (spotFree(g, spot.id)) for (const l of boats(g)) add(`${spot.id}:${l.id}`, l.name, '點上燈，放進河裡', spot, d, () => setDown(g, l, spot));
    if (spot.id !== 'raft') continue;
    if (!boats(g).length) add('raft:blank', '白紙摺的船', '點上燈，放進河裡', spot, d, () => setBlank(g));
    add('raft:go', '筏上發條', '繼續過河', spot, d + 0.01, () => {
      s.river.stop = 'passed';
      // Next time the boat comes first again, not this.
      g.setFocus(undefined);
      g.say('渡筏又慢慢動了起來。');
      return true;
    });
  }
  return out;
}

function setDown(g: Game, l: StrayLetter, spot: RiverSpot): boolean {
  g.setLetter(l.id, 'done');
  g.setLetter(spotKey(spot.id), 'done');
  g.state.river.afloat[l.id] = { from: spot.id, t: 0 };
  g.state.player.lean = 1;
  g.say(l.river!);
  return true;
}

function setBlank(g: Game): boolean {
  g.setLetter(BLANK, 'done');
  g.state.river.afloat[BLANK] = { from: 'raft', t: 0 };
  g.state.river.finale = 0;
  g.state.player.lean = 1;
  // Nothing is written on it and nothing is said.
  g.state.noticeAt = -Infinity;
  return true;
}

/** Any key: straight to the end of the ending. */
export function skipFinale(g: Game): void {
  if (!finaleOn(g)) return;
  for (const b of Object.values(g.state.river.afloat)) b.t = Infinity;
  endFinale(g);
}
function endFinale(g: Game): void {
  const r = g.state.river;
  r.finale = -1;
  if (r.back) {
    Object.assign(g.state, r.back.state);
    r.afloat = r.back.afloat;
    r.back = null;
    r.stop = '';
    return;
  }
  g.state.river.stop = 'passed';
  g.say('四盞燈停在很遠的地方，沒有滅。渡筏慢慢靠岸。');
}

/** The ending can be seen again: all four are on the water. */
export const seenFinale = (g: Progress): boolean => onWater(g, BLANK);
/** 重看放河燈: the raft mid-river and the four boats setting off again; everything is put back after it. */
export function replayFinale(g: Game): boolean {
  const s = g.state;
  const F = g.level.ferry;
  if (!F || !s.won || !s.roaming || !seenFinale(g) || finaleOn(g)) return false;
  const { player, ferry, reel, climb } = s;
  s.river.back = structuredClone({ state: { player, ferry, reel, climb }, afloat: s.river.afloat });
  const mid = SPOTS[2];
  s.climb = null;
  Object.assign(player, { x: mid.x, y: mid.y, vx: 0, vy: 0, grounded: true, onCloth: false, lean: 1 });
  Object.assign(ferry, { raftX: mid.x, riding: 1, target: F.xs[0] });
  Object.assign(reel, { hooked: false, latched: false });
  s.river.stop = 'wait';
  s.river.finale = 0;
  // The three set off ahead, one behind the other; the blank one follows.
  s.river.afloat = { [BLANK]: { from: 'raft', t: 0 } };
  STRAYS.filter((l) => !l.slot).forEach((l, i) => (s.river.afloat[l.id] = { from: SPOTS[i].id, t: SPOTS[i].lower + 3.4 - i }));
  s.noticeAt = -Infinity;
  return true;
}

/** The ferry's receiver saw them too: once a visit, then their usual line. */
export function riverTalk(g: Game, r: Resident, met: boolean): string | undefined {
  const s = g.state.river;
  if (r.id !== 'ferry-receiver' || !met || s.told || !seenFinale(g)) return undefined;
  s.told = true;
  return g.state.river.afloat[BLANK] ? '剛才河上有燈。我數了，四盞。' : '那天晚上，河上有燈。我數了，四盞。';
}

export function riverStep(g: Game, dt: number): void {
  const r = g.state.river;
  for (const b of Object.values(r.afloat)) b.t += dt;
  if (r.stop === 'passed' && !g.state.ferry.riding) r.stop = '';
  if (r.finale < 0) return;
  r.finale += dt;
  if (r.finale >= FINALE.SECONDS) endFinale(g);
}

/** The goal panel at the ferry, while a boat is still in the bag. */
export function riverGoal(g: Game): { title: string; text: string } | undefined {
  const title = '（可選）放河燈';
  if (finaleOn(g)) return { title, text: '點一下畫面或按任意鍵可以略過。' };
  if (!here(g)) return undefined;
  const n = boats(g).length;
  if (g.state.river.stop === 'wait')
    return { title, text: n && spotFree(g, 'raft') ? '按 Tab 挑一艘小船，按 F 放進河裡。每個地方放一艘。' : n ? '這裡放過了。按 F 繼續過河。' : '把白紙摺的船也放下去，或繼續過河。' };
  if (!n) return { title, text: '三艘小船都放下了，布袋裡還有一艘白紙摺的。搭渡筏到河中央，把它也放下去。' };
  const left = SPOTS.filter((x) => spotFree(g, x.id));
  const up = left.filter((x) => x.id !== 'raft').map((x) => x.name);
  const where = [up.length ? `爬梯子上軌道步道，走到${up.join('和')}` : '', left.some((x) => x.id === 'raft') ? '搭渡筏到河中央，它會停下來等你' : ''].filter(Boolean);
  return { title, text: `布袋裡有 ${n} 艘小船，每個地方放一艘：${where.join('；')}。` };
}
