import type { Resident } from '../level/types';
import type { Game, Interaction } from './game';
import { CARRIER, LETTERS, MAP_TIP, delivered } from './letters';
import type { QuestState } from './progress';

/**
 * 沒有地址的信 (H01 §18.52, §18.62): sorting for the sleeping postman, then the letters nobody can
 * place go to the river (river.ts). Data and rules only. Progress lives in the save's `quests`: `stray` is
 * 'met' once taken on and 'done' once the postman is awake; each letter is 'met' in your bag and
 * 'done' in its pigeonhole (or, later, on the river). Nothing here counts towards the city's lights.
 */
export const STRAY = 'stray';
export const BLANK = 'stray-blank';

/** Which way a sack goes: the disc's side decides. */
export type SackSide = 'down' | 'up';

export interface StrayLetter {
  id: string;
  sack: SackSide;
  name: string;
  look: string;
  /** Whose pigeonhole; undefined: nobody can tell. */
  slot?: string;
  clues?: [string, string];
  /** As it goes into the right one. */
  fits?: string;
  /** Read out as its boat is set down on the river. */
  river?: string;
}

export const STRAYS: StrayLetter[] = [
  {
    id: 'stray-wax', sack: 'down', name: '「給每天數籃子的人」', slot: 'slot-05',
    look: '封口上了防水蠟，寫著「給每天數籃子的人」。',
    clues: ['這封信過過水，字卻沒花。不是這一格。', '籃子要過河，先經過誰的桌子？'],
    fits: '格子邊緣有一圈圈水痕，信剛好滑進去。',
  },
  {
    id: 'stray-flip', sack: 'down', name: '「給每天送信的人」', slot: 'slot-07',
    look: '字全部上下顛倒，寫著「給每天送信的人」。',
    clues: ['要倒過來才讀得懂。不是這一格。', '誰看出去，這些字剛好是正的？'],
    fits: '這格從來沒放過信，連灰塵都整整齊齊。原來也有人寫信給他。',
  },
  { id: 'stray-indigo', sack: 'down', name: '浸過靛藍的信', look: '浸過靛藍，字只剩一半，看不出要給誰。', river: '「你染壞的那塊布，我一直掛著。現在看，其實很好看。」' },
  {
    id: 'stray-oil', sack: 'up', name: '「給頂針老是不見的人」', slot: 'slot-02',
    look: '沾著機油，寫著「給頂針老是不見的人」。',
    clues: ['這味道，像上了油的滑輪。不是這一格。', '有工作台的地方，才聞得到這種油味。'],
    fits: '信一放進去，格子裡滾出一枚頂針。',
  },
  {
    id: 'stray-iron', sack: 'up', name: '「給住在巷子後面的人」', slot: 'slot-03',
    look: '熨得一條摺痕都沒有，寫著「給住在巷子後面的人」。',
    clues: ['信封還是溫的。不是這一格。', '前面負責曬，後面負責熨。是哪條巷子？'],
    fits: '平平整整，一推就到底。',
  },
  { id: 'stray-bridge', sack: 'up', name: '畫著橋的信', look: '蠟筆畫著一座橋，橋頭有兩個小人。沒寫要給誰。', river: '「橋修好了喔。我長高了一點，你回來可能認不出我。」' },
  { id: 'stray-button', sack: 'up', name: '縫著扣子的信', look: '裡面硬硬的，縫著一顆大扣子。沒寫要給誰。', river: '「你的扣子我縫好了。忘了問，衣服要送去哪裡。」' },
];

/** The pigeonholes up the hall's stairs: the lining's people below, the front's above, as on the city map. */
export const SLOTS: { id: string; station: number; name: string; x: number; y: number }[] = [
  { id: 'slot-07', station: 7, name: '07 倒掛郵差', x: -0.95, y: 0.42 },
  { id: 'slot-06', station: 6, name: '06 染匠', x: 0.35, y: 0.42 },
  { id: 'slot-05', station: 5, name: '05 渡口收件員', x: 1.1, y: 0.628 },
  { id: 'slot-04', station: 4, name: '04 老裁縫', x: 1.7, y: 1.044 },
  { id: 'slot-03', station: 3, name: '03 熨布師傅', x: 2.3, y: 1.46 },
  { id: 'slot-02', station: 2, name: '02 補丁匠', x: 2.9, y: 1.876 },
  { id: 'slot-01', station: 1, name: '01 黃帽孩子', x: 3.95, y: 2.5 },
];
const REACH = 0.15;

/** Where the lower sack lands, by the crooked-window door. */
export const SACK_AT = { x: 4.5, reach: 0.35 };

/** This visit only: how far each sack has slid (−1 on the tray, 1 there), and the slots tried. */
export interface StrayState {
  down: number;
  up: number;
  tries: Record<string, string[]>;
}
export const freshStray = (): StrayState => ({ down: -1, up: -1, tries: {} });

const TEXT = {
  ask: '三封都到了……呼……剩下那兩袋，你幫我分一下好嗎……分揀盤你會轉的……',
  asked: '郵差說完又睡著了。右平台的托盤上有兩袋信：一袋走下層，一袋走上層。',
  asleep: '呼……右邊往下……左邊往上……信格在分信間……',
  wake: '嗯？都放好了？「你每天送信，好像都沒有人寫給你。這封是給你的。」……咦，是給我的？',
  boats: '剩下三封，寫信的人自己也不知道對方在哪。郵差說這種信都交給河，摺成三艘小船交給你，又遞來一張白紙：「這張是多的。你要不要也寫一封？」',
  after: '今天有人寄信給我。……我再看一次。',
};

type Progress = { quests: Record<string, QuestState> };

/** From the save alone (the city map too): the three letters are delivered and level 7 is mended. */
export const strayOpen = (finished: boolean, quests: Progress['quests']): boolean =>
  finished && LETTERS.every((l) => delivered({ quests, hasFound: () => false }, l));
/** Someone is waiting: not taken on yet. */
export const strayWaiting = (finished: boolean, quests: Progress['quests']): boolean => strayOpen(finished, quests) && !quests[STRAY];

const here = (g: Game): boolean => !!g.level.sorter && !!g.level.backLayer && g.state.won && g.state.roaming;
/** The postman hangs there asleep. */
export const asleep = (g: Game): boolean => here(g) && strayOpen(g.finished, g.quests) && g.quests[STRAY] !== 'done';
/** The sorting is on: taken over and not finished. */
export const onShift = (g: Game): boolean => here(g) && g.quests[STRAY] === 'met';

export const held = (g: Progress): StrayLetter[] => STRAYS.filter((l) => g.quests[l.id] === 'met');
const collected = (g: Progress, side: SackSide) => STRAYS.every((l) => l.sack !== side || !!g.quests[l.id]);
export const allPlaced = (g: Progress): boolean => STRAYS.every((l) => !l.slot || g.quests[l.id] === 'done');
/** Still on the tray, sliding, or waiting to be opened; gone once its letters are in the bag. */
export const sackThere = (g: Game, side: SackSide): boolean => onShift(g) && !collected(g, side);
export const sacksMoving = (g: Game): boolean => [g.state.stray.down, g.state.stray.up].some((t) => t >= 0 && t < 1);

/** The postman's talk while this is open (undefined: their usual lines), moving it on when due. */
export function strayTalk(g: Game, r: Resident): string | undefined {
  if (r.id !== CARRIER) return undefined;
  if (g.quests[STRAY] === 'done') return TEXT.after;
  if (!asleep(g)) return undefined;
  if (!g.quests[STRAY]) {
    g.setLetter(STRAY, 'met');
    g.say(TEXT.asked);
    return TEXT.ask;
  }
  if (!allPlaced(g)) return TEXT.asleep;
  g.setLetter(STRAY, 'done');
  g.setLetter(BLANK, 'met');
  g.say(TEXT.boats);
  return TEXT.wake;
}

/** The way to the tray from here. */
const toTray = (g: Game): string => {
  const at = g.region();
  if (at === 'right') return '';
  if (at === 'left' || at === 'cloth') return g.state.anchor === 'upper' ? '過橋到右平台，' : '按 1 搭橋到右平台，';
  return `${rampInWay(g)}走分信間的階梯上右平台，`;
};

export function strayInteractions(g: Game): Interaction[] {
  if (!onShift(g)) return [];
  const s = g.state;
  const p = s.player;
  const SO = g.level.sorter!;
  const out: Interaction[] = [];
  if (!p.grounded || p.onCloth || s.climb || s.layerMove) return out;
  const at = (x: number, y: number, r: number) => Math.abs(p.y - y) < 0.1 && Math.abs(p.x - x) <= r;
  if (s.layer === 1) {
    for (const slot of SLOTS) {
      if (!at(slot.x, slot.y, REACH)) continue;
      for (const l of held(g))
        out.push({
          id: 'letter', kind: 'delivery', key: `${slot.id}:${l.id}`, name: l.name, at: { x: slot.x, y: slot.y },
          label: `放進「${slot.name}」的信格`, ready: true, reason: '', distance: Math.abs(p.x - slot.x), run: () => place(g, l, slot.id),
        });
    }
    return out;
  }
  const open = (side: SackSide, x: number, y: number, name: string): void => {
    out.push({
      id: 'letter', kind: 'delivery', key: `sack-${side}`, name, at: { x, y }, label: '打開郵袋收信', ready: true, reason: '',
      distance: Math.abs(p.x - x), run: () => take(g, side),
    });
  };
  const door = SO.door.y;
  if (at(SACK_AT.x, door, SACK_AT.reach) && sackThere(g, 'down') && s.stray.down >= 1) open('down', SACK_AT.x, door, '襯裡的郵袋');
  if (at(SO.tray.x, SO.tray.y, SO.tray.radius)) {
    if (sackThere(g, 'up') && s.stray.up >= 1) open('up', SO.tray.x, SO.tray.y, '正面的郵袋');
    else if (['down', 'up'].some((side) => sackThere(g, side as SackSide) && s.stray[side as SackSide] < 0)) {
      const why = blocked(g);
      out.push({
        id: 'letter', kind: 'delivery', key: 'send', name: '接籃架', at: { x: SO.tray.x, y: SO.tray.y },
        label: side(g) === 'up' ? '寄出走上層的郵袋' : '寄出走下層的郵袋', ready: !why, reason: why,
        distance: Math.abs(p.x - SO.tray.x), run: () => send(g),
      });
    }
  }
  return out;
}

const side = (g: Game): SackSide => (g.state.reel.teeth < 0 ? 'up' : 'down');

function blocked(g: Game): string {
  const s = g.state;
  if (sacksMoving(g) || s.sorter.practice >= 0) return '郵袋還在分揀盤上，等它停下來。';
  if (s.reel.hooked) return '先按 X 收回身線。';
  if (!s.latched) return g.level.sorter!.texts.notLatched;
  if (!s.reel.latched || !s.reel.teeth) return g.level.sorter!.texts.notSorted;
  if (s.stray[side(g)] >= 0 || !sackThere(g, side(g)))
    return side(g) === 'down'
      ? '剩下這袋走上層。到下層解開分揀盤、掛上身線，站上左邊腳墊拉到底，再扣住。'
      : '剩下這袋走下層。到下層解開分揀盤、掛上身線，站上右邊腳墊拉到底，再扣住。';
  return '';
}

function send(g: Game): boolean {
  const to = side(g);
  g.state.stray[to] = 0;
  g.say(to === 'down' ? '郵袋滑進分揀盤，往下層去了。到歪窗小門邊收信。' : '郵袋滑進分揀盤，往上層繞一圈，等它回到托盤。');
  return true;
}

function take(g: Game, from: SackSide): boolean {
  const letters = STRAYS.filter((l) => l.sack === from);
  for (const l of letters) g.setLetter(l.id, 'met');
  g.say(`袋子裡有 ${letters.length} 封信。拿到分信間，一格一格對對看。`);
  return true;
}

function place(g: Game, l: StrayLetter, slot: string): boolean {
  if (l.slot === slot) {
    g.setLetter(l.id, 'done');
    g.say(`${l.fits}${allPlaced(g) ? '有名字的信都放好了，剩下三封怎麼都對不上。回左岸叫醒郵差吧。' : ''}`);
    return true;
  }
  const tries = (g.state.stray.tries[l.id] ??= []);
  tries.push(slot);
  if (l.clues) g.say(l.clues[Math.min(1, tries.length - 1)]);
  else g.say(`名牌對不上。信封上沒寫要給誰。${new Set(tries).size >= 3 ? '也許這封，本來就沒有格子。' : ''}`);
  return true;
}

/** The sacks slide on; the upper loop stamps the postmark if it is still missing. */
export function strayStep(g: Game, dt: number): void {
  const st = g.state.stray;
  const SO = g.level.sorter;
  if (!SO) return;
  for (const way of ['down', 'up'] as const) {
    if (st[way] < 0 || st[way] >= 1) continue;
    st[way] = Math.min(1, st[way] + dt / (way === 'up' ? SO.loopSeconds : SO.dropSeconds));
    if (st[way] < 1) continue;
    if (way === 'down') g.say('郵袋停在歪窗小門邊。走過去按 F 收信。');
    else {
      const first = g.postmarkMissing;
      g.state.sorter.postmark = true;
      g.say(`郵袋繞了一圈回到托盤。按 F 收信。${first ? '袋口蓋上了一枚繞圈的郵戳（收進布冊背面）。' : ''}`);
    }
  }
}

/** One line for the goal panel once the postman is awake: the boats are for the river (river.ts). */
export const strayNote = (g: Game): string =>
  g.quests[STRAY] === 'done' && g.quests[BLANK] === 'met' ? `布袋裡還有沒放下的小船：帶到第 5 關回線渡口，放進河裡。${MAP_TIP}` : '';

/** Level 7: the ramp hangs over the disc's handle and the hall's lower door (H01 §18.68). */
export const rampInWay = (g: Game): string =>
  g.level.sorter && g.state.anchor === 'lower' && !g.state.layer && g.region() !== 'right' ? '先按 X 拆下布坡，' : '';

/** The goal panel while this is open. */
export function strayGoal(g: Game): { title: string; text: string } | undefined {
  if (!asleep(g)) return undefined;
  if (!g.quests[STRAY]) return { title: '（可選）郵差睡著了', text: '郵差掛在那裡睡著了。到左岸邊緣找他說說話。' };
  const title = '（可選）替郵差代班';
  if (allPlaced(g)) return { title, text: '有名字的信都放好了，剩下三封沒有地址。回左岸叫醒郵差。' };
  const s = g.state;
  const n = held(g).length;
  const mail = n ? `身上有 ${n} 封信：${rampInWay(g)}走進分信間，站到信格前，按 Tab 挑信、按 F 放進去。放錯沒關係。` : '';
  if (sacksMoving(g)) return { title, text: '郵袋正在路上。' + mail };
  if (sackThere(g, 'down') && s.stray.down >= 1) return { title, text: '下層的郵袋停在歪窗小門邊，走過去按 F 收信。' + mail };
  if (sackThere(g, 'up') && s.stray.up >= 1) return { title, text: '上層的郵袋回到右平台的托盤了，按 F 收信。' + mail };
  const [down, up] = [sackThere(g, 'down'), sackThere(g, 'up')];
  if (down && up) return { title, text: `${toTray(g)}在托盤按 F 寄出郵袋。分揀盤轉向哪邊，就寄哪一袋。` };
  if (down || up)
    return { title, text: `${mail}還有一袋在托盤上，要走${up ? '上' : '下'}層：${mail ? '' : rampInWay(g)}到下層解開分揀盤、掛上身線，站上${up ? '左' : '右'}邊腳墊拉到底、扣住，再回托盤寄出。` };
  return { title, text: mail };
}
