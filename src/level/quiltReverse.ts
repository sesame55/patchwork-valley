import type { LevelData } from './types';

/**
 * Level 8 · 被單的另一面 (H01 §11), greybox. The underside of level 1: the same banks, bridge width,
 * low eyelet and cloth root. You start in the valley and mend your own way from below, in three
 * body-line stages (reelStages):
 *
 *  0. 左半窗: 2 → ramp up to the left bank, turn the cloth end over (the first handle is under it),
 *     hook, drop to the valley, pull the left half-window up from the left pad, latch, X. The residents
 *     sew the first stretch of white line and put up a ladder against the left wall.
 *  1. 右半窗: 1 → bridge, cross, hook the right handle, wrap the post at the bank edge (the straight line
 *     scrapes the bank), drop to the valley, pull the right half-window down from the right pad until it
 *     meets the left one, latch, X. Letting go half-way only resets the right half.
 *  2. 最後一段: hook the shuttle in the middle of the valley, stand on the centre pad, E: the red line
 *     crosses the valley and the residents sew a white line along it. Once sewn, X winds the red line
 *     back and the path holds by itself: the ending.
 *
 * Optional: the rubbing of the joined window (home-window, the last page of the cloth book), and two ✦.
 */

const TOP = 2.5;
const FLOOR = 0.42;
const LEFT_EDGE = -2.055;
const RIGHT_EDGE = 2.05;

const leftHalf = {
  label: '左半窗',
  needs: 'clothEnd',
  // Close to the bank edge so the line to the valley clears the bank's corner.
  handle: { x: -2.35, y: TOP, radius: 0.3 },
  handleAt: { x: -2.35, y: TOP + 0.42 },
  pad: { minX: -1.2, maxX: -0.7, y: FLOOR },
  // Kept clear of the ladder trigger (−2.055…−1.655).
  check: { x: -1.45, y: FLOOR, radius: 0.15 },
  teeth: 2,
  maxLength: 3.6,
  toothSeconds: 0.3,
  texts: {
    hook: '從腹側挑出紅線頭，掛上回程布頭底下的梭柄。沿坡往下走到左邊白墊的正上方，按 1 把布改接到上扣眼，布離開腳下，你就落到白墊上。再按 E 把左半窗拉上來。',
    teeth: ['喀，第一齒。左半窗從谷底升起一半。', '第二齒，喀。左半窗升到中央了。到白墊左邊的止回扣按 F 扣住。'],
    back: ['退回一格，左半窗落回谷底。', '退回一格，左半窗降下一些。'],
    notReady: '左半窗還沒升到中央',
    full: '左半窗已經升到中央。到白墊左邊的止回扣按 F 扣住。',
    latch: '喀！左半窗扣在中央。按 X 收回身線。',
    fallBack: '左半窗落回谷底。',
    retractBack: '沒扣住，左半窗落回谷底。',
    retractKeep: '左半窗留在中央。兩岸的居民沿著你的紅線接上第一段白線，還在左牆放下一道回梯。',
  },
};

const rightHalf = {
  label: '右半窗',
  handle: { x: 3.0, y: TOP, radius: 0.3 },
  handleAt: { x: 3.0, y: TOP + 0.42 },
  pad: { minX: 0.6, maxX: 1.1, y: FLOOR },
  check: { x: 1.4, y: FLOOR, radius: 0.15 },
  teeth: 2,
  maxLength: 3.6,
  toothSeconds: 0.3,
  // 繞柱反拉: the post at the bank edge lifts the line clear of the bank (straight, it scrapes).
  post: { spot: { x: 2.45, y: TOP, radius: 0.2 }, at: { x: 2.2, y: TOP + 0.4 } },
  blocks: [{ minX: RIGHT_EDGE, maxX: 6.4, minY: FLOOR, maxY: TOP + 0.1, name: '右岸邊緣' }],
  texts: {
    hook: '從腹側挑出紅線頭，掛上右岸的梭柄。直接拉會擦到岸邊：先到岸邊的導柱按 F 繞線。',
    teeth: ['喀，第一齒。右半窗從上方降下一半。', '第二齒，喀。右半窗降到和左半窗一樣高。到白墊右邊的止回扣按 F 扣住。'],
    back: ['退回一格，右半窗升回上方。', '退回一格，右半窗升起一些。'],
    notReady: '右半窗還沒降到左半窗的高度',
    full: '兩片半窗一樣高了。到白墊右邊的止回扣按 F 扣住。',
    latch: '喀！兩片半窗在中央合上了。按 X 收回身線。',
    fallBack: '右半窗升回上方。',
    retractBack: '沒扣住，右半窗升回上方。左半窗和回梯都還在。',
    retractKeep: '兩片窗合在一起了。谷底中央的止回梭亮了起來。',
    wrap: '把紅線掛進導柱頂的槽裡，線從岸邊上方繞過去了。走上布橋到右邊白墊的正上方，按 2 再按 1，布離開腳下，你就落到白墊上。',
  },
};

const lastLine = {
  label: '最後一段紅線',
  // 止回梭 in the middle of the valley; the centre pad beside it.
  handle: { x: -0.3, y: FLOOR, radius: 0.25 },
  handleAt: { x: -0.3, y: FLOOR + 0.42 },
  pad: { minX: 0.05, maxX: 0.5, y: FLOOR },
  // No check on the last stage (finale): kept for the type only.
  check: { x: 0.25, y: FLOOR, radius: 0 },
  teeth: 1,
  maxLength: 3.6,
  toothSeconds: 0.5,
  finale: {
    sewSeconds: 4,
    sewing: '兩岸的居民沿著紅線，一針一針縫上白線……站穩，別鬆手。',
    sewn: '白線縫好了。按 X，把你的線收回來。',
    early: '紅線收回來了，白線還沒縫完，居民停下針等你。再掛一次止回梭，拉出紅線。',
  },
  texts: {
    hook: '從腹側挑出紅線頭，掛上止回梭。站上中央的白墊，按 E 拉出最後一段紅線。',
    teeth: ['喀。最後一段紅線從止回梭拉出來，橫過整個谷。'],
    back: ['退回一格，紅線鬆了，居民停下針。'],
    notReady: '',
    full: '',
    latch: '',
    fallBack: '',
    retractBack: '',
    retractKeep: '',
  },
};

export const quiltReverse: LevelData = {
  id: 'quilt-reverse',
  name: '被單的另一面',
  kicker: '第二章 · 第八段 · 被單的另一面（灰盒）',
  usesAssetManifest: false,
  solids: [
    { minX: -6.4, maxX: LEFT_EDGE, top: TOP, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: RIGHT_EDGE, maxX: 6.4, top: TOP, bottom: -1.2, region: 'right', style: 'bank' },
    { minX: LEFT_EDGE, maxX: RIGHT_EDGE, top: FLOOR, bottom: -1.2, region: 'valley', style: 'floor' },
  ],
  bounds: { minX: -5.95, maxX: 5.95 },
  depth: { back: -1.4, front: 0.7 },
  // In the valley, looking up at the old stitches the bridge of level 1 walked over.
  spawn: { x: -0.2, y: FLOOR },
  cloth: {
    root: { x: -2.06, y: TOP },
    hangEnd: { x: -1.72, y: 0.78 },
    width: 0.9,
    thickness: 0.05,
  },
  eyelets: {
    upper: { x: 2.06, y: TOP },
    lower: { x: 1.99, y: 0.5 },
  },
  // Not reached by walking: the level ends when the last red line is wound back (finale).
  exit: { x: 5.3, y: TOP, region: 'right', halfWidth: 0.35 },
  lines: {
    opening: '郵局的歪窗小門通到谷底，頭上就是你第一次走過的那座布橋。接好這條路，布籃就能交給歪窗那戶的孩子。',
    winTitle: '路接好了',
    winLine: '孩子接到布籃，把補好的窗角扣上橋欄。上層小車送出下一籃，下層空筏帶回一卷新線。',
    anchors: ['右岸上扣眼（布橋）', '谷底低扣眼（坡道）', '只縫左岸（垂下）'],
    threadLower: '布接到谷底的低扣眼，從左岸斜斜搭下來。沿著坡可以走上左岸。',
    win: '紅線收回腰側，白線自己撐住了。孩子把補好的窗角扣上橋欄；上層小車送出下一籃，下層的空筏帶回一卷新線，在你頭上和腳下錯身而過。',
  },
  ladders: [
    // Put up by the residents once the left half-window is latched (stage 0 done).
    { x: LEFT_EDGE, y: FLOOR, reach: 0.4, dir: -1, top: { x: LEFT_EDGE - 0.45, y: TOP }, afterStage: 1 },
  ],
  reel: leftHalf,
  reelStages: [leftHalf, rightHalf, lastLine],
  halfWindows: {
    z: -1.0,
    width: 0.62,
    height: 0.8,
    left: { x: -0.32, fromY: -0.2, toY: 1.6 },
    right: { x: 0.32, fromY: 3.4, toY: 1.6 },
    white: { from: { x: LEFT_EDGE, y: TOP - 0.05 }, to: { x: RIGHT_EDGE, y: TOP - 0.05 }, z: 0.35 },
  },
  flipEnding: {
    seconds: 11.5,
    // Under the quilt: the upper cart (behind, above the banks) and the empty raft on the valley floor.
    cart: { fromX: -4.8, toX: 4.8, y: 3.75, z: -1.1 },
    raft: { fromX: 4.6, toX: -4.6, y: FLOOR, z: -0.95 },
    // The front: level 1's bridge from the left bank's root to the upper eyelet, its rail behind it.
    bridge: { fromX: LEFT_EDGE, toX: RIGHT_EDGE, y: TOP, railY: TOP + 0.38 },
    actorAt: { x: -2.9, y: TOP },
    child: { fromX: 3.7, toX: 1.1, y: TOP, z: -0.12 },
    yarn: { from: { x: -4.6, y: TOP }, to: { x: -1.75, y: TOP + 0.48 } },
    captions: {
      under: '上層小車送出下一籃，下層的空筏帶回一卷新線，在你頭上和腳下錯身而過。',
      front: '翻到正面：布橋底下多了一道白線。孩子跑過橋來，接你的布籃。',
      clip: '孩子取下籃邊補好的窗角，扣上橋欄。線團鼠也跳了上來，背上的紅線接上了白線。',
    },
  },
  // 線團鼠 (H01 §15.5, piece 8): it runs ahead of you all the way to the far end of the right bank,
  // under the crooked window. Befriended there, its yarn is the one the ending's mouse carries onto
  // the rail; the ending plays the same with or without it.
  critter: {
    id: 'reverse-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      // Left bank, past the cloth end (−3.0): it runs as you come to turn the cloth end over.
      { x: -3.9, y: TOP },
      // Right bank, between the handle (3.0) and the child's sketch (4.3): a flee point only.
      { x: 3.7, y: TOP },
      // Far end of the right bank under the crooked window, clear of the sketch (…4.6).
      { x: 5.1, y: TOP },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠蹲在回程布頭後面，背上的線團鼓得滿滿的。一看到你，牠就從谷上一躍，跳到了右岸。',
      '線團鼠沿著右岸一路跑到最裡面，停在歪窗底下，回頭等你。',
    ],
    doneText: '線團鼠在歪窗底下等你，線頭朝著谷上那道白線。你摸摸牠，把這一段線捲上去。',
    // Only its own piece: the full message waits for all eight parts (YARN_FULL_LINE, H01 §17.5 #2).
    yarn: { part: 8, line: '白線拐過窗角，留了一個剛好能穿過紅線的圈。' },
  },
  toggles: [
    {
      // 回程布頭: the frayed end on the left bank; turned over, it shows the first handle.
      id: 'clothEnd',
      name: '回程布頭',
      label: '翻開回程布頭',
      spot: { x: -3.0, y: TOP, radius: 0.3 },
      doneText: '翻開回程布頭，底下藏著一支梭柄。旁邊縫著一行小字：「從這裡回家」。',
      visual: 'ticket',
      art: { minX: -3.3, maxX: -2.75, top: 3.05, bottom: 2.6, z: -0.3 },
      // H01 §15.11 K: 「從這裡回家」 on the cloth end's back, read once it is turned over. cloth_end is
      // about ±0.043 thick, so the text sits just outside its back face (at −0.02 it was buried).
      lettering: { text: '從這裡回家', node: 'cloth_end', at: [0, 0, -0.05], width: 0.36, back: true },
    },
    {
      // The last page of the cloth book: the joined window, rubbed from the valley floor.
      id: 'windowRubbing',
      name: '窗格拓印',
      label: '拓下合好的窗格',
      spot: { x: 1.75, y: FLOOR, radius: 0.15 },
      needsStage: 2,
      waitHint: '窗還沒合上',
      missing: '拓印板還縮在谷底。等兩片半窗合上，板子才會伸出來。',
      doneText: '拓下合好的窗格。「從下面看，那扇窗一點也不歪。」',
      optional: true,
      collect: 'home-window',
      visual: 'rubbing',
    },
    {
      // 探索: the pair of level 1's thread-mouse button, at the far end of the left bank.
      id: 'oldButton',
      name: '另一顆舊鈕扣',
      label: '撿起舊鈕扣',
      spot: { x: -5.4, y: TOP, radius: 0.3 },
      doneText: '左岸最裡面躺著一顆舊鈕扣，和線團鼠送你的那顆是一對。',
      optional: true,
      curio: true,
      collect: 'reverse-button',
      visual: 'curio',
      look: { shape: 'button', color: '#b9824a', z: -0.3 },
    },
    {
      // 探索: once the left half-window is up, a child draws a window on the right bank.
      id: 'childSketch',
      name: '孩子畫的窗',
      label: '看看地上的畫',
      spot: { x: 4.3, y: TOP, radius: 0.3 },
      needsStage: 1,
      waitHint: '地上什麼也沒有',
      missing: '右岸的地上空空的。對岸好像有孩子在看你。',
      doneText: '對岸的孩子在地上畫了一扇窗，窗角歪歪的，旁邊寫著「等你回來」。',
      optional: true,
      curio: true,
      collect: 'reverse-child-sketch',
      visual: 'curio',
      look: { shape: 'card', color: '#efe6d2', z: -0.4, appears: true },
    },
  ],
  decor: [
    // The underside of level 1: its drying line and the crooked window, seen from below.
    { kind: 'drying-line', x: 0, y: 4.2, w: 4.4, h: 0, z: -1.2 },
    { kind: 'window', x: 4.6, y: 3.4, w: 0.7, h: 0.55, z: -1.15 },
  ],
};
