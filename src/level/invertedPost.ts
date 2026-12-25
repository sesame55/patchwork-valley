import type { LevelData, Solid } from './types';

/**
 * Level 7 · 倒掛郵局 (H01 §11), greybox. The post office hangs under the patch shop's floor, so its
 * layout mirrors level 2: a left bank and a thin right platform at Y 2.5, and one lower floor at
 * Y 0.42 that runs under the platform to the crooked-window door (exit).
 *
 *  - The bridge (1) lifts the 接籃架 through a pulley; F at its check latches it (cut the line and it
 *    stays up). The basket waits on the tray beside it.
 *  - On the lower floor the body line turns the 分揀盤: the left pad pulls it to the upper outlet
 *    (empty mailbag rack), the right pad to the lower outlet (the crooked window). One tooth each way,
 *    Q eases back to the middle, F at the check latches it.
 *  - With both latched, F at the tray sends the basket. Upper: it loops back to the tray with a
 *    postmark (first time only); unlatch and choose again. Lower: it goes through the door, which opens.
 *  - The mailbags by the left wall are a return ladder from the lower floor up to the left bank.
 *  - Optional: the route sign on the left bank shows which outlet has the crooked window.
 *
 * A side route (H01 §18.51), greybox: 分信間 — the hall of pigeonholes behind the post office, with stairs of
 * letter drawers from the lower floor up to the right platform. Its upper door is bolted on the platform's
 * side, so the first way over is still the bridge; once unbolted, every trip between the disc and the tray
 * can take the stairs. The rack still needs the taut bridge.
 */

const TOP = 2.5;
const FLOOR = 0.42;
const PLATFORM_BOTTOM = 2.2;

/** 分信間: the lower way in (between the left pad and the handle), the upper door (right of the tray). */
const HALL_IN = -0.3;
const HALL_DOOR = 4.65;
const HALL_STAIR = { left: 0.95, width: 0.3, count: 9 };
const hallStairs: Solid[] = Array.from({ length: HALL_STAIR.count }, (_, k) => ({
  minX: HALL_STAIR.left + k * HALL_STAIR.width,
  maxX: HALL_STAIR.left + (k + 1) * HALL_STAIR.width,
  top: Math.round((FLOOR + ((k + 1) * (TOP - FLOOR)) / (HALL_STAIR.count + 1)) * 1000) / 1000,
  bottom: -1.2,
  region: 'back',
  style: 'wood',
}));
const HALL_LANDING = HALL_STAIR.left + HALL_STAIR.count * HALL_STAIR.width; // 3.65

export const invertedPost: LevelData = {
  id: 'inverted-post',
  name: '倒掛郵局',
  kicker: '第二章 · 第七段 · 倒掛郵局（灰盒）',
  usesAssetManifest: false,
  solids: [
    { minX: -6.4, maxX: -2.05, top: TOP, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: 2.05, maxX: 5.8, top: TOP, bottom: PLATFORM_BOTTOM, region: 'right', style: 'platform' },
    { minX: -2.05, maxX: 5.8, top: FLOOR, bottom: -1.2, region: 'valley', style: 'floor' },
    { minX: 5.8, maxX: 6.4, top: 3.9, bottom: -1.2, style: 'wall' },
  ],
  bounds: { minX: -5.6, maxX: 5.62 },
  depth: { back: -1.4, front: 0.7 },
  spawn: { x: -4.8, y: TOP },
  backLayer: {
    name: '分信間',
    kind: 'hall',
    z: -1.6,
    solids: [
      { minX: -2.4, maxX: HALL_STAIR.left, top: FLOOR, bottom: -1.2, region: 'back', style: 'floor' },
      ...hallStairs,
      { minX: HALL_LANDING, maxX: 5.4, top: TOP, bottom: -1.2, region: 'back', style: 'floor' },
    ],
    bounds: { minX: -2.1, maxX: 5.15 },
    portal: { x: HALL_IN, y: FLOOR, reach: 0.3, front: '下層' },
    portals: [
      { x: HALL_DOOR, y: TOP, reach: 0.27, front: '右平台', needs: 'hallDoor', shut: '門閂在右平台那一側。從右平台按 F 拉開，這扇門才會通。' },
    ],
    zoom: 1.2,
    room: { minX: -2.4, maxX: 5.4, height: 4.1 },
    front: '郵局前面',
    blocked: '在分信間裡碰不到布橋和分揀盤。走到門邊按 S（或 ↓）回到前面。',
    guide: '整面牆都是信格。抽屜疊成的階梯連著上下兩層：下面的門通分揀盤，上面的門通右平台。走到門邊按 S（或 ↓）出去。',
  },
  // Revisits: the ramp, so the whole level can be walked to the crooked-window door and back.
  mendedAnchor: 'lower',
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
  exit: {
    x: 5.3,
    y: FLOOR,
    region: 'valley',
    halfWidth: 0.35,
    // The crooked-window door under the platform; opens when the basket goes through it.
    gate: { minX: 4.2, maxX: 4.8, top: PLATFORM_BOTTOM, bottom: FLOOR, style: 'wall' },
  },
  lines: {
    opening: '順著染坊的布坡往下走。郵局倒吊在補丁工坊的地板底下，布籃由倒掛郵差接著。',
    winTitle: '布籃送往歪窗',
    winLine: '分揀盤轉向下層，布籃鑽進畫著歪窗的小門。下一站是被單的另一面。',
    anchors: ['右平台上扣眼（布橋）', '下層低扣眼（坡道）', '只縫左岸（垂下）'],
    threadLower: '布接到下層的低扣眼，從左岸斜斜搭成一道坡，可以走下去。',
    win: '布籃在前面帶路，你跟著穿過歪窗小門，往谷底支線去。',
  },
  ladders: [
    // 郵袋堆: mailbags piled against the left wall, climbed back up to the left bank.
    { x: -2.05, y: FLOOR, reach: 0.4, dir: -1, top: { x: -2.5, y: TOP } },
  ],
  rack: {
    name: '接籃架',
    check: { x: 2.75, y: TOP, radius: 0.4 },
    minX: 2.45,
    maxX: 3.35,
    restY: TOP,
    lift: 1.0,
    z: -0.55,
    pulley: { x: 2.25, y: 4.0, z: -0.55 },
  },
  reel: {
    handle: { x: 0.6, y: FLOOR, radius: 0.35 },
    handleAt: { x: 0.6, y: FLOOR + 0.42 },
    // Right pad: lower outlet (toward the crooked window). Left pad: upper outlet (mailbag rack).
    pad: { minX: 2.3, maxX: 2.9, y: FLOOR },
    // Kept clear of the mailbag ladder trigger (−2.05…−1.65).
    padBack: { minX: -1.5, maxX: -0.9, y: FLOOR },
    check: { x: 1.4, y: FLOOR, radius: 0.2 },
    teeth: 1,
    maxLength: 3.6,
    toothSeconds: 0.4,
    texts: {
      hook: '從腹側挑出紅線頭，掛上分揀盤的拉柄。左邊腳墊把盤子轉向上層，右邊腳墊轉向下層。',
      teeth: [],
      back: [],
      notReady: '分揀盤還停在中間',
      full: '盤子轉到底了。到拉柄右邊的止回扣按 F 扣住。',
      latch: '喀！分揀盤扣住了。按 X 收回身線，回右平台把布籃放上接籃架。',
      fallBack: '分揀盤轉回中間，窗口又空白了。',
      retractBack: '沒扣住，分揀盤轉回中間。',
      retractKeep: '分揀盤仍扣在原位。',
      sides: {
        back: '喀，分揀盤轉向上層。窗口露出空郵袋的圖案。',
        front: '喀，分揀盤轉向下層。窗口露出一扇歪窗。',
        middle: '退回一格，分揀盤回到中間，窗口空白。',
        switchFirst: '盤子轉向另一邊了。先按 Q 退回中間，再到這邊拉。',
      },
    },
  },
  sorter: {
    tray: { x: 3.9, y: TOP, radius: 0.35 },
    disc: { x: 0.6, y: 1.55, z: -0.9 },
    door: { x: 4.5, y: FLOOR },
    loopSeconds: 3.2,
    dropSeconds: 2.4,
    collect: 'postmark-loop',
    carrier: {
      id: 'post-carrier',
      hello: '籃子先到了！我接住啦，幫你放在對岸的托盤上。',
      bye: '蓋好章了！這籃寄給歪窗那戶的孩子，跟著它走。',
    },
    texts: {
      place: '把布籃推上接籃架。布籃沿滑槽滑進分揀盤……',
      loopBack:
        '布籃從上層出口繞過空郵袋回收架，又回到托盤，籃邊多了一枚繞圈的郵戳（收進布冊背面）。這不是回家的路：解開分揀盤，改拉右邊。',
      loopAgain: '布籃又繞了一圈回到托盤。上層只通往空郵袋回收架：解開分揀盤，改拉右邊。',
      delivered: '布籃從下層出口滑出，鑽進畫著歪窗的小門，門慢慢打開了。下到下層，往右走出郵局。',
      notLatched: '接籃架還在低處，布籃對不上分揀盤的入口。用布橋把接籃架抬到頂，再扣住止回扣。',
      notSorted: '分揀盤還沒扣在任何出口上。到下層牽身線，選一邊拉到底再扣住。',
      busy: '布籃正在分揀盤上，等它停下來。',
      practicePlace: '郵差留下一個練習郵包。把它推上接籃架，滑進分揀盤……',
      practiceBack:
        '練習郵包從上層出口繞過空郵袋回收架，回到托盤，袋口蓋上了一枚繞圈的郵戳（收進布冊背面）。',
      practiceUp: '練習郵包只走上層。到下層解開分揀盤，站上左邊腳墊拉到底，再扣住。',
    },
  },
  // Only talks (H01 §17.7, §18.40); the scenery draws them. Letters come in stage 2 (§18.39).
  residents: [
    {
      id: 'post-carrier',
      name: '倒掛郵差',
      at: { x: 0.23, y: 3.97, z: -0.68 },
      inScene: true,
      // They hang over the drop; the mailbag ladder's head on the left bank is where you can hear them.
      from: { x: -2.5, y: TOP },
      // Under their (upside-down) head, clear of the player and the selection tag on a phone too.
      bubble: { x: 2.2, y: 1.2 },
      reach: 0.35,
      lines: {
        first: '別怕，倒過來的是我，不是你。郵局就掛在工坊的地板底下，待久就習慣了。',
        thanks: '信會自己找路，籃子不行。分揀盤轉對了邊，它才知道往哪走。',
        after: '歪窗那邊的路通了。積了好久的信，我得一封一封理出來。',
      },
    },
  ],
  // 線團鼠 (H01 §15.5, piece 7): peeking over the left bank's edge above the mailbag pile, it slides
  // down the mailbags to the lower floor, then runs under the right platform toward the crooked-window
  // door. The exit (not an F) wins here, so it can be befriended any time before walking out.
  critter: {
    id: 'post-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -2.9, y: TOP },
      // Between the left pad (−1.5…−0.9) and the handle (0.6): a flee point only.
      { x: -0.3, y: FLOOR },
      // Under the right platform, right of the right pad (2.3…2.9), short of the door (4.2).
      { x: 3.3, y: FLOOR },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠趴在左岸邊往下看。一看到你，牠就抱著郵袋滑了下去。',
      '線團鼠從郵袋堆裡拖出一段紅線，沿著下層一路往歪窗小門跑。',
    ],
    doneText: '線團鼠停在歪窗小門前，紅線的另一頭纏著一角信封，上面寫著「歪窗那戶」。你把線解下來，捲回牠背上的線團。',
    yarn: { part: 7, line: '郵袋裡有一封沒寄出的信，線就纏在信封上，收件人是「歪窗那戶」。' },
  },
  toggles: [
    {
      // Optional reading: which outlet has the crooked window (the basket's corner shows the same window).
      id: 'sign',
      name: '路牌',
      label: '翻看路牌背面',
      spot: { x: -3.6, y: TOP, radius: 0.35 },
      doneText: '路牌背面畫著兩個出口：上層是空郵袋回收架，下層畫著一扇歪窗，和布籃窗角上的一模一樣。',
      optional: true,
      visual: 'ticket',
      art: { minX: -3.85, maxX: -3.35, top: 3.25, bottom: 2.75, z: -0.6 },
      // 「分揀」 on the front only; the back keeps its two-outlet picture (H01 §15.11 J).
      lettering: { text: '分揀', node: 'sort_sign', at: [0, 0, 0.034], width: 0.3 },
    },
    {
      // 探索: an envelope that fell down the patch shop's mail chute (level 2, overhead).
      id: 'chuteLetter',
      name: '滑道口掉下的信封',
      label: '撿起掉下來的信封',
      spot: { x: 5.3, y: TOP, radius: 0.3 },
      doneText: '天花板的滑道口掉下一封信，信封上蓋著補丁工坊的章。原來頭頂上就是工坊的地板。',
      optional: true,
      curio: true,
      collect: 'post-chute-letter',
      visual: 'curio',
      look: { shape: 'card', color: '#efe6d2', z: -0.5 },
    },
    {
      // 探索: once the crooked-window door opens, a letter shows in the mailbags behind it.
      id: 'homeLetter',
      name: '寫給歪窗的信',
      label: '撿起門後的信',
      spot: { x: 3.9, y: FLOOR, radius: 0.3 },
      needsState: 'unlocked',
      waitHint: '門還關著',
      missing: '歪窗小門還關著，門縫裡好像夾著什麼。',
      doneText: '門後的郵袋堆裡有一封信，收件人寫著「舊被單谷．歪窗那戶」。字跡和布籃窗角上的針腳很像。',
      optional: true,
      curio: true,
      collect: 'post-home-letter',
      visual: 'curio',
      look: { shape: 'card', color: '#c35b3c', z: -0.4, appears: true },
    },
    {
      // 分信間的捷徑: bolted on the platform's side, so the bridge comes first.
      id: 'hallDoor',
      name: '分信間的門閂',
      label: '拉開門閂',
      spot: { x: HALL_DOOR, y: TOP, radius: 0.3 },
      doneText: '門閂拉開了。門後是分信間，一道階梯直通下層。按 W（或 ↑）進去，以後上下層不必再繞郵袋堆和布橋。',
      optional: true,
      mended: true,
      visual: 'door',
      art: { minX: HALL_DOOR - 0.27, maxX: HALL_DOOR + 0.27, top: TOP + 1.08, bottom: TOP, z: -1.3 },
    },
    {
      // 分信間: away from the stairs, at the foot of the wall of pigeonholes.
      id: 'slotTag',
      name: '「歪窗那戶」的信格',
      label: '看看那一格',
      layer: 1,
      spot: { x: -1.6, y: FLOOR, radius: 0.35 },
      doneText: '每一格都貼著名牌。「歪窗那戶」那一格是空的，邊角卻磨得發亮，像是有人天天來看。名牌掉在地上，你先替他們收好。',
      optional: true,
      curio: true,
      collect: 'post-slot-tag',
      visual: 'curio',
      look: { shape: 'card', color: '#e2c27a', z: -1.75, glintY: 0.45 },
    },
  ],
  decor: [
    // Upside-down post office: the shop floor overhead with its chute, sorting windows on the back wall.
    { kind: 'window', x: -0.6, y: 3.4, w: 0.7, h: 0.55, z: -1.3 },
    { kind: 'window', x: 1.8, y: 3.4, w: 0.7, h: 0.55, z: -1.3 },
    { kind: 'track', x: 1.9, y: FLOOR, w: 4.6, h: 0, z: -0.35 },
  ],
};
