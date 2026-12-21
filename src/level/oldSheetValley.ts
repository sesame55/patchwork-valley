import type { LevelData } from './types';

/**
 * 舊被單谷 — every gameplay position lives here.
 * Art can be swapped or rescaled without touching the game flow: move these numbers instead.
 * The placeholder actor is about 0.9 units tall.
 */
const BANK_TOP = 2.5;
const FLOOR = 0.42;
const LEFT_EDGE = -2.055;
const RIGHT_EDGE = 2.05;

export const oldSheetValley: LevelData = {
  id: 'old-sheet-valley',
  name: '舊被單谷',
  kicker: '第一段 · 舊被單谷',
  usesAssetManifest: true,
  solids: [
    { minX: -6.4, maxX: LEFT_EDGE, top: BANK_TOP, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: RIGHT_EDGE, maxX: 6.4, top: BANK_TOP, bottom: -1.2, region: 'right', style: 'bank' },
    { minX: LEFT_EDGE, maxX: RIGHT_EDGE, top: FLOOR, bottom: -1.2, region: 'valley', style: 'floor' },
  ],
  bounds: { minX: -5.95, maxX: 5.95 },
  depth: { back: -1.4, front: 0.7 },
  spawn: { x: -4.5, y: BANK_TOP },
  lines: { opening: '家門口的舊被單谷。左岸的布只縫住一端，對岸就是今天要走的路。' },
  cloth: {
    root: { x: -2.06, y: BANK_TOP },
    hangEnd: { x: -1.72, y: 0.78 },
    width: 0.9,
    thickness: 0.05,
  },
  eyelets: {
    upper: { x: 2.06, y: BANK_TOP },
    lower: { x: 1.99, y: 0.5 },
  },
  cover: {
    name: '掛布',
    hingeY: BANK_TOP,
    minX: 1.42,
    maxX: 2.04,
    bottomY: 0.3,
    z: 0.55,
    // ≈166°: nearly upright once open (was 2.45, which slanted back through the actor, §16 item 16).
    openAngle: 2.9,
    triggers: [
      { minX: RIGHT_EDGE, maxX: 3.2, y: BANK_TOP },
      { minX: 1.15, maxX: 1.95, y: FLOOR },
    ],
  },
  exit: {
    x: 5.3,
    y: BANK_TOP,
    region: 'right',
    halfWidth: 0.35,
    gate: { minX: 4.95, maxX: 5.65, top: BANK_TOP + 1.2, bottom: BANK_TOP, style: 'wall' },
  },
  touchLatch: { x: -0.5, y: FLOOR, radius: 0.3 },
  // H01 §17.7, §18.11: the yellow-hat child on the right bank, by the crooked-window house. The old
  // button is the one the 線團鼠 leaves when you catch it (valley-mouse), not the pocket's ticket.
  residents: [
    {
      id: 'valley-kid',
      name: '黃帽孩子',
      at: { x: 3.95, y: BANK_TOP, z: -0.45 },
      reach: 0.55,
      quest: { wants: 'valley-mouse', itemName: '舊鈕扣' },
      lines: {
        first: '你有看到一顆舊鈕扣嗎？我外套上掉了一顆，好像被線團鼠叼到谷底去了。',
        waiting: '線團鼠最愛把亮亮的東西藏進線團。牠跑下谷底了，你跟過去看看？',
        done: '就是這顆！你留著吧，掛在線軸上剛好。我去橋頭插一面小旗，等橋修好，大家一看就知道路通了。',
        already: '咦，你身上那顆舊鈕扣……是我外套上的！你留著吧。我去橋頭插一面小旗。',
        thanks: '小旗插好了。歪窗那戶的燈還沒亮，你師傅是不是也往那邊去了？',
        after: '路修好了，小旗也插上了。等廣場開市，我也要沿著這條路去看看。',
      },
      doneMoveTo: 2.75,
      change: { kind: 'flag', x: 2.3, y: BANK_TOP, z: -0.35 },
    },
  ],
  // 探索: a thread mouse that leads you down into the valley and back to the far end of the left bank.
  critter: {
    id: 'valley-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -3.3, y: BANK_TOP },
      { x: -0.9, y: FLOOR },
      { x: -5.5, y: BANK_TOP },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠嚇了一跳，背上的線團一路鬆開，拖著紅線跳進谷底去了。',
      '線團鼠沿著岩壁爬回左岸，躲到左岸最裡面去了。地上的紅線一路通到那裡。',
    ],
    doneText: '線團鼠不跑了，在你手套上蹭了蹭。你把牠一路拖下的紅線捲回牠背上的線團。牠留下一顆舊鈕扣，跟在你身後。',
    yarn: { part: 1, line: '師傅收工那天，線團從工作籃滾出家門，一段一段散在城裡。這隻小鼠背起線團，決定把它們全部找回來。' },
  },
  toggles: [
    {
      // 探索: a pocket stitched on the cloth's free end, only reachable while the cloth hangs down.
      id: 'pocket',
      name: '布角口袋',
      label: '翻看布角的口袋',
      spot: { x: -1.65, y: FLOOR, radius: 0.4 },
      needsAnchor: 'hang',
      missing: '布角縫著一個小口袋，可是布繃在扣眼上，搆不到。拆線讓布垂下來再看看。',
      doneText: '布角的口袋裡有一張摺起來的舊車票：「回程記得坐靠窗的位子。」',
      optional: true,
      curio: true,
      collect: 'valley-pocket',
      visual: 'pocket',
    },
  ],
};
