import type { Resident } from '../level/types';
import type { Game } from './game';

/**
 * 郵差的三封信 (H01 §18.39, §18.41): optional letters to carry back along the mended road. Data and
 * rules only, no rendering. Progress lives in the save's `quests` under the letter's id: 'met' is in
 * your bag, 'done' is delivered. A wrong try costs nothing: whoever looks at it says what they see.
 */
export interface Letter {
  id: string;
  name: string;
  /** What can be read off the envelope (the book). Never says who it is for. */
  look: string;
  /** Resident who takes it, and what they say then. */
  to: string;
  thanks: string;
  /** What it says inside, for the book once delivered. */
  content: string;
  /** Everyone else's look at the envelope: always a real clue. */
  clues: Record<string, string>;
}

/** The letter behind level 7's crooked-window door is this ✦ find. */
export const HOME_FIND = 'post-home-letter';
export const CARRIER = 'post-carrier';

export const LETTERS: Letter[] = [
  {
    id: 'letter-blue',
    name: '沾藍印的信',
    look: '一角染成靛藍，摸起來硬硬的，像泡過很多次水。收件人寫著「給手永遠洗不乾淨的人」。',
    to: 'dye-artisan',
    thanks: '「給手永遠洗不乾淨的人」……哈，那就是我。「洗到第七次，顏色才像傍晚的河。」原來那塊布，真的掛在窗上了。',
    content: '上次那塊布，我掛在窗上了。洗到第七次，顏色才像傍晚的河。謝謝你沒有放棄它。',
    clues: {
      'valley-kid': '好藍喔！我們谷裡的水才沒有這麼藍。',
      'shop-patcher': '這角泡過不只一次。會這樣泡的，只有靠染缸吃飯的人。',
      'lane-neighbor': '我只負責晾，顏色是送來的時候就染好的。',
      'plaza-tailor': '我的手只有針孔，沒有顏色。往河的下游找找看。',
      'ferry-receiver': '對岸染坊的布送來時，我的手也會沾到一點這種藍。',
    },
  },
  {
    id: 'letter-three',
    name: '只剩門牌的信',
    look: '雨水把字糊掉了，只看得出「三號」。封口夾著一小截木夾子。',
    to: 'lane-neighbor',
    thanks: '三號就是我家！是谷裡寄來的，問起那條被大風吹走的花被單。在我這裡，一直收著呢。我這就晾出來，等人來拿。',
    content: '那陣大風把我的花被單吹走了。要是飄到你家，先幫我收著。等橋通了，我就去拿。',
    clues: {
      'valley-kid': '我們這裡的房子沒有號碼，只有窗戶。',
      'shop-patcher': '這木夾子是夾布用的。哪裡布掛得最多，就去哪裡問。',
      'plaza-tailor': '廣場的攤子不編號。巷子裡的人家才編。',
      'ferry-receiver': '三號？上游來的布籃常寫這個號碼。',
      'dye-artisan': '我頭上那排曬布架，偶爾會掉下寫著號碼的布標。',
    },
  },
  {
    id: 'letter-home',
    name: '畫著歪窗的信',
    look: '沒寫門牌，只畫著一扇歪歪的窗。字跡很像布籃窗角上的針腳。',
    to: 'valley-kid',
    thanks: '是歪窗那戶的信！沒有人在家……這封不是寫給我們的，不可以拆。我幫你放在窗台，回來的人一眼就看得到。',
    content: '沒有拆開。它在窗台上，等那戶的人回來。',
    clues: {
      'shop-patcher': '這扇窗歪得和你師傅插的針一樣。那戶在橋的那一頭，你就是從那裡來的。',
      'lane-neighbor': '谷裡每家都在布角繡窗。繡歪的，只有一家。',
      'plaza-tailor': '你師傅以前常站在收件台，看著谷裡那扇窗。',
      'ferry-receiver': '我只收籃子，不收窗戶。這是谷裡的記號。',
      'dye-artisan': '這扇窗我洗過七次。布是從谷裡來的。',
    },
  },
];

type Progress = Pick<Game, 'quests' | 'hasFound'>;

export const delivered = (g: Progress, l: Letter) => g.quests[l.id] === 'done';

/** In the bag: taken from the basket, or (the crooked-window one) picked up behind the door. */
export const holding = (g: Progress, l: Letter) =>
  !delivered(g, l) && (g.quests[l.id] === 'met' || (l.id === 'letter-home' && g.hasFound(HOME_FIND)));

export const heldLetters = (g: Progress): Letter[] => LETTERS.filter((l) => holding(g, l));

/** The same from the save alone, for the city map: `finished` is level 7's. */
export const basketWaiting = (finished: boolean, quests: Game['quests']): boolean =>
  finished && LETTERS.some((l) => l.id !== 'letter-home' && !quests[l.id]);

/** Level 7 finished and its two letters not taken yet: they wait in the basket on the left bank. */
export const basketFull = (g: Game): boolean =>
  !!g.level.residents?.some((r) => r.id === CARRIER) && basketWaiting(g.finished, g.quests);

/** What the carrier says as the letters slide down. */
export const HANDOUT = '路通了，積了好久的信也該走了。可是字都糊了，你幫我認認看，是誰家的？';

/** The carrier's talk once the letters are out (undefined: their usual lines). */
export function carrierLine(g: Game, r: Resident): string | undefined {
  if (r.id !== CARRIER || basketFull(g) || !g.quests['letter-blue']) return undefined;
  const left = LETTERS.filter((l) => !delivered(g, l));
  if (!left.length) return '三封都到了。以後再有信，我就知道該找誰。';
  if (left.some((l) => l.id === 'letter-home' && !holding(g, l)))
    return '歪窗小門後面，好像還夾著一封。你下去的時候幫我看看。';
  return `還有 ${left.length} 封在你身上。認不出來，就拿給路上的人看看。`;
}

export const MAP_TIP = '按 M 開地圖，點站名就能直接過去。';

/** One line for the goal panel while looking around: letters waiting, or letters to deliver. */
export function letterNote(g: Game): string {
  if (basketFull(g)) return '左岸邊緣的取信籃裡有信。';
  const n = heldLetters(g).length;
  // Until the first one is delivered: the walk back is long, and the map takes you there (H01 §18.69).
  const tip = LETTERS.some((l) => delivered(g, l)) ? '' : MAP_TIP;
  return n ? `身上有 ${n} 封信：走近居民，按 Tab 挑信、按 F 交出去。${tip}` : '';
}
