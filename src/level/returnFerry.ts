import type { LevelData, Solid } from './types';

/**
 * Level 5 · 回線渡口 (H01 §11), greybox. Chapter 2 opens here: the body line (身線, H01 §10).
 *
 * Side view: 左岸 (spawn −3, handle −1.9, foot pad −4.8…−3.8, check −4.6, bell, basket)
 * → river (raft over a catch cloth at Y 0, return ladder on the left wall) → 右岸 (染坊收件處).
 *
 * Hook the line on the handle, back onto the pad, E twice pulls the raft from the far bank to the
 * near bank (one tooth = 0.8). F at the check latches it: the short gate opens and the basket boards.
 * X winds the line back, walk onto the raft, F winds the raft's own clockwork across to the right bank,
 * then F at the receiving table hands the basket over. Optional: with the raft stopped mid-river
 * (tooth 1) the rubbing board by the pad slides out (ferry-ripple).
 *
 * A side route (H01 §18.50), greybox: 軌道步道 — level 4's cart track passes right over the river. A ladder
 * on the right bank goes up to the walk beside it, over two swinging boards, to a rolled-up ladder over the
 * left bank. Only the right end is open at first, so the first crossing is still the raft's; once the
 * ladder is down the river can be walked over both ways, which no basket can.
 */

const BANK = 2;
const WATER = 0;

/**
 * 軌道步道, right to left: the walk, two boards hung over the river, the walk again, like an
 * arched bridge: hop up to the middle (0.24 each), walk down the other side. Above the track's rail (4.53).
 */
const TRACK: [minX: number, maxX: number, top: number][] = [
  [2.0, 4.3, 4.62],
  [0.12, 1.58, 4.86],
  [-1.72, -0.28, 5.1],
  [-5.2, -2.12, 4.86],
];
/** Between the life ring and the receiving table; between the rubbing board and the bell. */
const LADDER_RIGHT = 2.42;
const LADDER_LEFT = -3.1;

export const returnFerry: LevelData = {
  id: 'return-ferry',
  name: '回線渡口',
  kicker: '第二章 · 第五段 · 回線渡口（灰盒）',
  usesAssetManifest: false,
  noBridge: true,
  solids: [
    { minX: -6.4, maxX: -1.6, top: BANK, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: -1.6, maxX: 1.6, top: WATER, bottom: -1.2, region: 'water', style: 'water' },
    { minX: 1.6, maxX: 6.4, top: BANK, bottom: -1.2, region: 'right', style: 'bank' },
    ...TRACK.map(([minX, maxX, top]): Solid => ({ minX, maxX, top, bottom: top - 0.1, region: 'roof', style: 'roof' })),
  ],
  bounds: { minX: -5.5, maxX: 5.5 },
  depth: { back: -1.2, front: 0.7 },
  rise: { from: 3.2, to: 4.6, lift: 1.7 },
  climbs: [
    { id: 'up', name: '軌道的梯子', x: LADDER_RIGHT, bottom: BANK, top: TRACK[0][2], reach: 0.25 },
    { id: 'down', name: '放下的梯子', x: LADDER_LEFT, bottom: BANK, top: TRACK[3][2], reach: 0.2, needs: 'trackLadder' },
  ],
  spawn: { x: -3, y: BANK },
  // No bridge here (noBridge): kept only because every level carries one cloth.
  cloth: { root: { x: -1.6, y: BANK }, hangEnd: { x: -1.5, y: 1.2 }, width: 1.5, thickness: 0.08 },
  eyelets: { upper: { x: 1.6, y: BANK }, lower: { x: 1.6, y: WATER } },
  exit: { x: 5, y: BANK, region: 'right', halfWidth: 0.35 },
  lines: {
    opening: '跟著布籃下到河邊，這裡是被單的襯裡。對岸的渡口收件員正等著這一籃。',
    winTitle: '布籃交給了染坊',
    winLine: '紅線拉近渡筏，發條把布籃載過河，渡口收件員蓋章收下。下一站是風箱染坊。',
    anchors: ['—', '—', '—'],
  },
  ladders: [{ x: -1.6, y: WATER, reach: 0.4, dir: -1, top: { x: -2.35, y: BANK } }],
  reel: {
    handle: { x: -1.9, y: BANK, radius: 0.35 },
    handleAt: { x: -1.9, y: BANK + 0.42 },
    pad: { minX: -4.8, maxX: -3.8, y: BANK },
    check: { x: -4.6, y: BANK, radius: 0.3 },
    teeth: 2,
    maxLength: 3.6,
    toothSeconds: 0.3,
  },
  ferry: {
    xs: [0.8, 0, -0.8],
    width: 1.6,
    top: BANK,
    thickness: 0.2,
    rideSeconds: 3,
    gate: { minX: -1.72, maxX: -1.6, top: BANK + 0.8, bottom: BANK, style: 'wall' },
    bell: { x: -2.6, y: BANK, radius: 0.28 },
    bellFar: { x: 2.05, y: BANK, radius: 0.28 },
    basketAt: { x: -2.3, y: BANK },
    tableAt: { x: 3.1, y: BANK + 0.53, z: -0.42 },
  },
  // Only talks (H01 §17.7, §18.40); the scenery draws them. Letters come in stage 2 (§18.39).
  residents: [
    {
      id: 'ferry-receiver',
      name: '渡口收件員',
      at: { x: 3.94, y: BANK, z: -0.42 },
      inScene: true,
      reach: 0.6,
      lines: {
        first: '布籃到了，就知道上游平安。這張桌子空了好久。',
        thanks: '筏要靠穩才搬得動籃子。慢慢來，河不會跑。',
        after: '籃子我收好了。要過河就搖鈴，筏會自己過來。',
      },
    },
  ],
  // 線團鼠 (H01 §15.5, piece 5): shivering at the far end of the left bank (it runs once the player
  // steps onto the pad), drops onto the catch cloth in the river, then rides the current over to the
  // dyehouse door. Befriend it before handing the basket over (or stay to look around after the win).
  critter: {
    id: 'ferry-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -5.2, y: BANK },
      { x: -0.6, y: WATER },
      // Between the receiving table (2.5…3.5) and the dye strips (4.9…).
      { x: 4.2, y: BANK },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠在左岸最裡面發抖。一看到你，牠就咚一聲跳進河裡，落在下面的接布上。',
      '線團鼠抓著一段漂過來的紅線，順著水流漂到了對岸，往染坊門口跑去。',
    ],
    doneText: '線團鼠在染坊門口甩乾身上的水，嘴裡叼著一段濕透的紅線。你把它捲回牠背上的線團。',
    yarn: { part: 5, line: '線沉進河裡，順著水流到了被單的另一面。' },
  },
  toggles: [
    {
      id: 'ripple',
      name: '波紋拓印',
      label: '拓下波紋',
      spot: { x: -3.55, y: BANK, radius: 0.25 },
      readyAtTooth: 1,
      missing: '拓印板縮在牆裡。渡筏停在河中央時，對岸的檢修窗才會對齊，板子才伸出來。',
      doneText: '拓下河面的波紋。「船停在中間時，兩邊都聽得見鈴聲。」',
      optional: true,
      collect: 'ferry-ripple',
      visual: 'rubbing',
    },
    {
      id: 'handover',
      name: '交件',
      label: '把布籃交給收件員',
      spot: { x: 3.0, y: BANK, radius: 0.5 },
      handover: true,
      receiver: { id: 'ferry-receiver', line: '收到了！布籃到了，就知道上游平安。' },
      missing: '布籃還在渡筏上，渡筏要先靠上右岸。',
      doneText: '把布籃交給渡口收件員。',
      visual: 'handover',
    },
    {
      // 探索: on the catch cloth at the river's far end; only found by dropping into the river on purpose.
      id: 'cartWheel',
      name: '接布上的小木輪',
      label: '撿起接布上的小木輪',
      spot: { x: 1.25, y: WATER, radius: 0.3 },
      doneText: '接布上躺著一顆小木輪，和廣場送貨小車的輪子一模一樣。抬頭一看，廣場的軌道就在這條河的正上方。',
      optional: true,
      curio: true,
      collect: 'ferry-cart-wheel',
      visual: 'curio',
      look: { shape: 'button', color: '#b9824a', z: -0.2 },
    },
    {
      // 探索: past the receiving table, by the dyehouse door. Handing the basket over ends the level,
      // so it must be taken first.
      id: 'dyeStrip',
      name: '染坊門口的試染布條',
      label: '取一條試染布條',
      spot: { x: 5.2, y: BANK, radius: 0.3 },
      doneText: '染坊門口晾著一排試染的布條，其中一條和曬布巷台階縫裡的線頭是同一種紫紅色。收一條進布袋。',
      optional: true,
      curio: true,
      collect: 'ferry-dye-strip',
      visual: 'curio',
      look: { shape: 'card', color: '#7a3b5a', z: -0.55 },
    },
    {
      // 軌道步道: the parked cart at its far end is the one that lost the wheel down in the river.
      id: 'trackNote',
      name: '小車裡的貨單',
      label: '看看小車裡的貨單',
      spot: { x: -4.55, y: TRACK[3][2], radius: 0.35 },
      doneText: '一輛送貨小車停在軌道邊，少了一顆輪子。車裡夾著一張舊貨單：「廣場 → 河邊，布籃一只。」簽收欄上，是師傅的字。',
      optional: true,
      curio: true,
      collect: 'ferry-track-note',
      visual: 'curio',
      look: { shape: 'card', color: '#efe6d2', z: -0.12, glintY: 0.5 },
    },
    {
      // 軌道步道的捷徑: lets the ladder down to the left bank; from then on the river can be walked over.
      id: 'trackLadder',
      name: '捲起的梯子',
      label: '放下梯子',
      spot: { x: LADDER_LEFT, y: TRACK[3][2], radius: 0.35 },
      doneText: '繩梯嘩啦一聲放到左岸。按 S（或 ↓）爬下去，以後不搖鈴也能走過河。',
      optional: true,
      mended: true,
      visual: 'ladder',
      art: { minX: LADDER_LEFT - 0.2, maxX: LADDER_LEFT + 0.2, top: TRACK[3][2], bottom: BANK, z: -0.34 },
    },
  ],
  decor: [
    // 風箱染坊's door on the right bank, and the old line across the river behind the play plane.
    { kind: 'doorframe', x: 4.8, y: BANK, w: 0.8, h: 1.5, z: -0.8 },
    { kind: 'drying-line', x: 0, y: 4.1, w: 4.2, h: 0, z: -1.1 },
    // 檢修窗 on the far wall: lines up with the raft when it stops mid-river.
    { kind: 'window', x: 0, y: 1.25, w: 0.7, h: 0.55, z: -1.15 },
  ],
};
