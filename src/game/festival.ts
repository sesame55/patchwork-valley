import type { Resident } from '../level/types';
import { STIFF } from './cloth';
import type { Game, Interaction } from './game';
import { cityLights, type LightSource } from './lights';
import { LEVEL_ORDER } from '../level';

/**
 * 廣場縫補節 (H01 §18.46, §18.65), part 1: eight patches on a great quilt over level 4's yard, two rows of
 * four laid out as the city map is. The bridge's line also carries the quilt: tight lifts it so the
 * lower row is at hand, slack lets it down for the upper row. Data and rules only. Progress is the
 * save's `quests`: `festival` is 'met' once the tailor has asked; `festival-N` is 'done' while patch N
 * is in its own place, so a wrong one goes back to the basket when the page is left.
 *
 * Part 2 (§18.66), the feast: once all eight join, the line runs round, the neighbours whose errand or
 * letter is done come and light their lantern, and the tailor leaves a chair empty. `festival` is 'done'
 * from its first moment, so it plays once; `festival-lamp-…` is 'done' once that lantern has been lit.
 */
export const FESTIVAL = 'festival';
export const TAILOR = 'plaza-tailor';
/** Lit windows it takes: the eight stations and any two of the errands and letters. */
export const LIGHTS_NEEDED = 10;

export type Side = 'left' | 'right' | 'up' | 'down';
export const PATCH = 0.66;
/** The columns' middles, the row's height off the quilt's lower edge, and that edge let down and drawn up. */
export const COLUMNS = [2.86, 3.52, 4.18, 4.84];
export const EDGE = { down: 0.45, up: 1.2 };
export const BASKET = { x: 5.42, y: 0.42, reach: 0.24 };
export const YARD_Y = 0.42;
const YARD = { minX: 2.4, y: YARD_Y };
const LIFT_SECONDS = 0.7;

/** Patch N belongs in cell N: 1–4 along the top, 5–8 back along the bottom, as on the city map. */
export const cellOf = (n: number): { col: number; row: 0 | 1 } => (n <= 4 ? { col: n - 1, row: 1 } : { col: 8 - n, row: 0 });
const cellAt = (col: number, row: number): number => (col < 0 || col > 3 || row < 0 || row > 1 ? 0 : row ? col + 1 : 8 - col);
/** Where the red line comes in and goes out of each patch. */
export const LINE: Record<number, { from: Side; to: Side }> = {
  1: { from: 'down', to: 'right' }, 2: { from: 'left', to: 'right' }, 3: { from: 'left', to: 'right' }, 4: { from: 'left', to: 'down' },
  5: { from: 'up', to: 'left' }, 6: { from: 'right', to: 'left' }, 7: { from: 'right', to: 'left' }, 8: { from: 'right', to: 'up' },
};
const STEP: Record<Side, [col: number, row: number]> = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
export const after = (n: number): number => (n % 8) + 1;
export const PATCHES = [1, 2, 3, 4, 5, 6, 7, 8];
/** The order they come out of the basket. */
const PILE = [6, 3, 8, 1, 5, 2, 7, 4];

const CLUES: Record<number, string> = {
  1: '橋的一頭留著線，往工坊那邊去。',
  2: '左邊的線從谷裡來，右邊的線往晾著布的巷子去。',
  3: '左邊聞得到工坊的機油，右邊的布簾通往廣場。',
  4: '線走到右邊就往下轉，聽得到水聲。',
  5: '線從上面順著河階下來，往染坊漂。',
  6: '水從渡口那邊來，濕氣往郵局飄。',
  7: '剛收下染坊的布，最後一封往歪窗去。',
  8: '線從郵局來，在這裡往上翻，又回到橋邊。',
};
export const patchName = (n: number): string => `0${n} ${LEVEL_ORDER[n - 1].name}`;

/** `cells[c]`: the patch in cell c (0 none); `hand`: the one being carried; `lift` 0 down … 1 up. */
export interface FestivalState {
  cells: number[];
  hand: number;
  lift: number;
  up: boolean;
  fails: number;
  /** Seconds into the feast (−1: not on), and how long the finished quilt has been looked at. */
  feast: number;
  pause: number;
  /** The guests stay for the rest of the visit. */
  guests: boolean;
}

const key = (n: number) => `${FESTIVAL}-${n}`;
/** From the save alone: every station mended and enough windows lit. */
export const festivalOpen = (p: LightSource): boolean =>
  LEVEL_ORDER.every((L) => p.finished.has(L.id)) && cityLights(p).lit >= LIGHTS_NEEDED;
/** Something left to do there (the city map marks the plaza). */
export const festivalWaiting = (p: LightSource): boolean => festivalOpen(p) && p.quests[FESTIVAL] !== 'done';

const here = (g: Game): boolean => !!g.level.delivery && g.state.won && g.state.roaming && festivalOpen({ finished: g.mended, quests: g.quests });
/** The quilt hangs there: asked, and looking around the mended plaza. */
export const festivalOn = (g: Game): boolean => !!g.quests[FESTIVAL] && here(g);

/** This visit's quilt, put together from the save the first time it is asked for. */
export function quilt(g: Game): FestivalState {
  return (g.state.festival ??= {
    cells: [0, ...PATCHES.map((n) => (g.quests[key(n)] === 'done' ? n : 0))],
    hand: 0,
    lift: raised(g) ? 1 : 0,
    up: raised(g),
    fails: 0,
    feast: -1,
    pause: 0,
    guests: false,
  });
}
/** Patches still in the basket. */
export const inBasket = (q: FestivalState): number[] => PILE.filter((n) => q.hand !== n && !q.cells.includes(n));
const solvedNow = (g: Game): boolean => !!g.state.festival && solved(g.state.festival);
/** The bridge's line is tight: the quilt is drawn up. Finished, it stays up by itself. */
const raised = (g: Game): boolean => g.quests[FESTIVAL] === 'done' || solvedNow(g) || g.state.anchor !== 'hang' && g.state.tension >= STIFF;

/** Patch n's line runs on into the next one's: that one lies on the side it goes out of. */
export function joined(q: FestivalState, n: number): boolean {
  const at = q.cells.indexOf(n, 1);
  if (at < 1) return false;
  const { col, row } = cellOf(at);
  const [dc, dr] = STEP[LINE[n].to];
  const next = cellAt(col + dc, row + dr);
  return !!next && q.cells[next] === after(n);
}
export const solved = (q: FestivalState): boolean => PATCHES.every((n) => q.cells[n] === n);

const inYard = (g: Game): boolean => {
  const p = g.state.player;
  return p.x > YARD.minX && Math.abs(p.y - YARD.y) < 0.6 && !g.state.layer;
};
/** Standing at the quilt: the camera comes closer, and nothing may cover the cells. */
export const atQuilt = (g: Game): boolean => festivalOn(g) && inYard(g);
/** The cell in front of whoever stands here, or 0. */
export function cellHere(g: Game): number {
  const p = g.state.player;
  if (!inYard(g)) return 0;
  const col = COLUMNS.findIndex((x) => Math.abs(p.x - x) <= PATCH / 2);
  return col < 0 ? 0 : cellAt(col, quilt(g).up ? 0 : 1);
}

export function festivalTalk(g: Game, r: Resident): string | undefined {
  if (r.id !== TAILOR || !here(g)) return undefined;
  if (!g.quests[FESTIVAL]) {
    g.setLetter(FESTIVAL, 'met');
    g.say('右下的空地掛起了一張大被，旁邊的布籃裡有八塊布。從平臺左緣跳下去，走過承托板就到。');
    return '窗都亮得差不多了。我想縫一張大的，你來幫我接線好嗎？';
  }
  return solved(quilt(g)) ? '縫好了。你看，這不就是我們住的地方嗎？' : '收線，大被就升起來；放線就降下來。紅線接得起來，就對了。';
}

export function festivalInteractions(g: Game): Interaction[] {
  if (!festivalOn(g) || feastOn(g)) return [];
  const s = g.state;
  const p = s.player;
  const q = quilt(g);
  if (!p.grounded || p.onCloth || s.climb || s.layerMove || !inYard(g) || solved(q)) return [];
  const out: Interaction[] = [];
  const still = Math.abs(q.lift - (q.up ? 1 : 0)) < 0.02;
  const add = (k: string, name: string, label: string, x: number, run: () => boolean, reason = '') =>
    out.push({ id: 'letter', kind: 'delivery', key: k, name, at: { x, y: YARD.y }, label, ready: !reason, reason, distance: Math.abs(p.x - x), run });
  const cell = cellHere(g);
  if (cell && (q.hand || q.cells[cell])) {
    const old = q.cells[cell];
    const label = !q.hand ? `拿下「${patchName(old)}」` : old ? `和「${patchName(old)}」交換` : '縫在這一格';
    add('cell', q.hand ? patchName(q.hand) : '大被', label, COLUMNS[cellOf(cell).col], () => swap(g, cell), still ? '' : '大被還在動，等它停下來。');
  }
  const pile = inBasket(q);
  if (Math.abs(p.x - BASKET.x) <= BASKET.reach && (q.hand || pile.length))
    add('basket', '布籃', !q.hand ? '拿一塊布' : pile.length ? '換下一塊布' : '把布放回籃子', BASKET.x, () => draw(g));
  return out;
}

/** The next patch out of the basket; the one in hand goes back in. */
function draw(g: Game): boolean {
  const q = quilt(g);
  const pile = inBasket(q);
  const from = PILE.indexOf(q.hand);
  q.hand = (pile.find((n) => PILE.indexOf(n) > from) ?? pile[0]) || 0;
  g.say(q.hand ? `拿起「${patchName(q.hand)}」。${CLUES[q.hand]}` : '布放回籃子裡。');
  return true;
}

function swap(g: Game, cell: number): boolean {
  const q = quilt(g);
  const [put, old] = [q.hand, q.cells[cell]];
  q.cells[cell] = put;
  q.hand = old;
  // Only what stands in its own place is kept.
  if (old === cell) g.setLetter(key(cell), 'met');
  if (put === cell) g.setLetter(key(cell), 'done');
  g.state.player.lean = 1;
  if (solved(q)) {
    g.say('最後一段線接上了，紅線繞成一圈。退後一步看：這張大被，就是整座城的地圖。');
    return true;
  }
  if (!put) {
    g.say(`拿下「${patchName(old)}」。${CLUES[old]}`);
    return true;
  }
  const lines = [put, PATCHES.find((n) => after(n) === put)!].filter((n) => joined(q, n)).length;
  const full = !inBasket(q).length && !q.hand;
  if (full) q.fails++;
  g.say(
    (lines === 2 ? '兩邊的線都接上了。' : lines ? '一邊的線接上了。' : '縫好了，線頭還垂著。') +
      (old ? `換下「${patchName(old)}」。` : '') +
      (full && q.fails >= 3 ? '老裁縫從上面探頭：「怪了，這排法我好像在哪張圖上看過。」' : ''),
  );
  return true;
}

// ---------- the feast ----------

/** The five lanterns, left to right: whose errand or letter, who comes with it, what they say. */
export const LAMPS: { id: string; quest: string; guest: string; name: string; line: string }[] = [
  { id: 'button', quest: 'valley-kid', guest: 'kid', name: '黃帽孩子', line: '我把小旗也帶來了！' },
  { id: 'tape', quest: 'shop-patcher', guest: 'patcher', name: '補丁匠', line: '八塊一樣大，我量過了。' },
  { id: 'blue', quest: 'letter-blue', guest: 'artisan', name: '染匠', line: '底下那排的藍，我洗了七次。' },
  { id: 'three', quest: 'letter-three', guest: 'neighbor', name: '曬布鄰居', line: '那條花被單，今天有人來拿了。' },
  { id: 'home', quest: 'letter-home', guest: 'carrier', name: '倒掛郵差', line: '那封信還在窗台上。沒關係，信會等人。' },
];
export const lampKey = (id: string): string => `${FESTIVAL}-lamp-${id}`;
const earned = (g: Pick<Game, 'quests'>) => LAMPS.filter((l) => g.quests[l.quest] === 'done');

/** The line goes round first: patch n lights as it passes. */
export const RUN = { from: 0.4, each: 0.36 };
const SPEAK = { from: 3.8, each: 2.2, chair: 3, words: 4 };
export const FEAST_WORDS = '每戶人家，都縫過這條路。';
export interface Beat {
  at: number;
  until: number;
  text: string;
  guest?: string;
  lamp?: string;
  /** The closing words: the camera draws back. */
  last?: boolean;
}
/** What is said, by whom and when: as many turns as there are lanterns to light. */
export function feastBeats(g: Pick<Game, 'quests'>): Beat[] {
  const out: Beat[] = [];
  let t = SPEAK.from;
  const add = (secs: number, text: string, more: Partial<Beat> = {}) => {
    out.push({ at: t, until: t + secs, text, ...more });
    t += secs;
  };
  const lit = earned(g);
  for (const l of lit) add(SPEAK.each, `${l.name}：「${l.line}」`, { guest: l.guest, lamp: l.id });
  add(SPEAK.each, '渡口收件員：「渡筏今天停一天，大家都過來了。」', { guest: 'receiver' });
  const dark = LAMPS.length - lit.length;
  if (dark) add(SPEAK.each, `老裁縫：「還有 ${dark} 盞沒亮。不急，燈會等。」`, { guest: 'tailor' });
  add(SPEAK.chair, '老裁縫：「這張留著。他習慣傍晚才來。」', { guest: 'tailor' });
  add(SPEAK.words, FEAST_WORDS, { last: true });
  return out;
}
const feastEnd = (g: Game): number => feastBeats(g).at(-1)!.until;
export const feastOn = (g: Game): boolean => (g.state.festival?.feast ?? -1) >= 0;
export const beatNow = (g: Game): Beat | undefined => {
  const t = g.state.festival?.feast ?? -1;
  return t < 0 ? undefined : feastBeats(g).find((b) => t >= b.at && t < b.until);
};
/** Here for the rest of the visit: the ones upstairs and at the station have come down too. */
export const guestsHere = (g: Game): boolean => !!g.state.festival?.guests && festivalOn(g);
/** Where the tailor stands meanwhile, and the empty chair. */
export const TAILOR_AT = { x: 5.22, y: YARD.y };
export const CHAIR_X = 5.78;
/** The player walks to the middle of the row as it starts. */
export const PLAYER_X = 3.72;

function startFeast(g: Game): void {
  const q = quilt(g);
  g.setLetter(FESTIVAL, 'done');
  q.feast = 0;
  q.guests = true;
  g.state.talk = null;
  g.state.noticeAt = -Infinity;
}
export function skipFeast(g: Game): void {
  if (feastOn(g)) endFeast(g);
}
function endFeast(g: Game): void {
  quilt(g).feast = -1;
  for (const l of earned(g)) if (!g.quests[lampKey(l.id)]) g.setLetter(lampKey(l.id), 'done');
  g.say('大被就留在廣場了。旁邊那張椅子，空著。');
}

function feastStep(g: Game, q: FestivalState, dt: number): void {
  if (q.feast >= 0) {
    q.feast += dt;
    const lamp = beatNow(g)?.lamp;
    if (lamp && !g.quests[lampKey(lamp)]) g.setLetter(lampKey(lamp), 'done');
    if (q.feast >= feastEnd(g)) endFeast(g);
    return;
  }
  // A moment to look at it first; whoever finished the quilt before this was built gets it on walking in.
  const ready = solved(q) && atQuilt(g) && g.state.player.grounded && !g.state.player.onCloth;
  q.pause = ready ? q.pause + dt : 0;
  if (!ready) return;
  if (g.quests[FESTIVAL] !== 'done') {
    if (q.pause > 1.6) startFeast(g);
    return;
  }
  // An errand or letter done since: its lantern lights the next time someone stands here.
  const late = earned(g).find((l) => !g.quests[lampKey(l.id)]);
  if (late && q.pause > 1) {
    q.pause = -4;
    g.setLetter(lampKey(late.id), 'done');
    g.say(`又亮了一盞燈籠。${late.name}來過，留了一句話：「${late.line}」`);
  }
}

/** The quilt follows the bridge's line. */
export function festivalStep(g: Game, dt: number): void {
  if (!festivalOn(g)) return;
  const q = quilt(g);
  feastStep(g, q, dt);
  const up = raised(g);
  if (up !== q.up) {
    q.up = up;
    if (inYard(g) && !solved(q)) g.say(up ? '收緊了線，大被升起來，下排到了手邊。' : '線一鬆，大被降下來，上排到了手邊。');
  }
  const d = (up ? 1 : 0) - q.lift;
  q.lift += Math.sign(d) * Math.min(Math.abs(d), dt / LIFT_SECONDS);
}

/** The goal panel while the quilt is open. */
export function festivalGoal(g: Game): { title: string; text: string } | undefined {
  if (!here(g) || g.state.layer || g.state.layerMove) return undefined;
  if (!g.quests[FESTIVAL]) return { title: '（可選）老裁縫在找人', text: '城裡的窗都亮得差不多了。到右上收件台旁，找老裁縫說說話。' };
  const q = quilt(g);
  const title = '（可選）廣場縫補節';
  if (feastOn(g)) return { title, text: '點一下畫面或按任意鍵可以略過。' };
  if (solved(q)) {
    if (inYard(g)) return { title, text: '八塊布都接上了，紅線繞成一圈。這張大被，就是整座城的地圖。' };
    return g.quests[FESTIVAL] === 'done' ? undefined : { title, text: '八塊布都接上了。回右下的空地看看。' };
  }
  const pile = inBasket(q).length;
  if (!inYard(g)) return { title, text: `右下的空地掛著一張大被${pile ? `，還有 ${pile + (q.hand ? 1 : 0)} 塊布沒縫` : ''}。從平臺左緣跳下來，走過承托板就到。` };
  const rows = g.state.anchor === 'hang' ? '布橋沒接上，大被升不起來：先按 1 接上扣眼。' : q.up ? '現在補得到下排；按 Q 放線，換上排。' : '現在補得到上排；按 E 收線，換下排。';
  if (q.hand) return { title, text: `${patchName(q.hand)}：「${CLUES[q.hand]}」站到一欄前面，按 F 縫上。${rows}` };
  if (pile) return { title, text: `到右邊的布籃按 F 拿一塊布，再按一次換下一塊。${rows}` };
  return { title, text: `八塊都縫上了，線還沒繞成一圈。看看哪裡的線頭垂著，按 F 拿下來換一換。${rows}` };
}
