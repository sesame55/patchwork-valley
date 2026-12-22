import type { LevelData, Solid } from './types';

/**
 * Level 4 · 百衲布廣場 (H01 §06), greybox.
 *
 * Side view, left to right:
 *   左站 (station: spawn, cloth root; the cart and the 送貨架 wait below it on the rear lane)
 *   → permanent stairs down to the 下層 (low) → a trench (軌道斷點) you can climb out of only to the left
 *   → 右下 yard (承托板 leaning on the trench wall, 舊布票 at the far end).
 *   Up top: 安全平臺 (safe: upper eyelet, check latch, 廣場掛布 hanging down over the yard)
 *   → 收件台 (dock: lamp, basket).
 *
 * Behind the low floor (H05 §13): W at the foot of the stairs steps onto the plank walk along the cart
 * track, which runs left under the station to where the cart waits. Optional only; it stops short of
 * the trench, so it never gets around the board.
 *
 * The cart rides a rear lane behind the play plane. It sets off once the 送貨架 is latched up,
 * the 廣場掛布 is flipped, the 承托板 is laid and the 收件台 is lit, in any order, and only once.
 * The basket then rises to the dock; F there receives it and ends the level.
 */

const STATION_TOP = 2.3;
const LOW_TOP = 0.42;
const TRENCH_TOP = -0.38;
const UPPER_TOP = 3.2;

const STAIR_LEFT = -2.6;
const STAIR_W = 0.22;
const STAIR_COUNT = 9;
const STAIR_RISE = (STATION_TOP - LOW_TOP) / (STAIR_COUNT + 1);
const stairs: Solid[] = Array.from({ length: STAIR_COUNT }, (_, k) => ({
  minX: STAIR_LEFT + k * STAIR_W,
  maxX: STAIR_LEFT + (k + 1) * STAIR_W,
  top: Math.round((STATION_TOP - (k + 1) * STAIR_RISE) * 1000) / 1000,
  bottom: -1.2,
  region: 'stairs',
  style: 'wood',
}));

/** Trench (軌道斷點): three steps down on its left side, a wall too high to jump on its right. */
const TRENCH = { minX: 0.8, maxX: 2.0 };
const trenchSteps: Solid[] = [0.22, 0.02, -0.18].map((top, k) => ({
  minX: TRENCH.minX + k * 0.2,
  maxX: TRENCH.minX + (k + 1) * 0.2,
  top,
  bottom: -1.2,
  region: 'trench',
  style: 'wood',
}));

export const patchworkPlaza: LevelData = {
  id: 'patchwork-plaza',
  name: '百衲布廣場',
  kicker: '第四段 · 百衲布廣場（灰盒）',
  usesAssetManifest: false,
  solids: [
    // 左站: thin deck; the cart lane and the 送貨架 sit below and behind it.
    { minX: -6.4, maxX: STAIR_LEFT, top: STATION_TOP, bottom: 2.0, region: 'station', style: 'platform' },
    ...stairs,
    // 下層 (left of the trench).
    { minX: -6.4, maxX: TRENCH.minX, top: LOW_TOP, bottom: -1.2, region: 'low', style: 'floor' },
    ...trenchSteps,
    { minX: TRENCH.minX + 0.6, maxX: TRENCH.maxX, top: TRENCH_TOP, bottom: -1.2, region: 'trench', style: 'floor' },
    // 右下 yard: reached by the ramp (or over the laid board).
    { minX: TRENCH.maxX, maxX: 6.4, top: LOW_TOP, bottom: -1.2, region: 'yard', style: 'floor' },
    // 上層: 安全平臺 and 收件台; the left edge overhangs the low floor, so a drop never lands in the yard.
    { minX: 0.6, maxX: 2.8, top: UPPER_TOP, bottom: 2.9, region: 'safe', style: 'platform' },
    { minX: 2.8, maxX: 6.4, top: UPPER_TOP, bottom: 2.9, region: 'dock', style: 'platform' },
  ],
  bounds: { minX: -5.95, maxX: 5.95 },
  depth: { back: -1.2, front: 0.7 },
  spawn: { x: -5.3, y: STATION_TOP },
  cloth: {
    root: { x: STAIR_LEFT, y: STATION_TOP },
    hangEnd: { x: -2.42, y: 1.05 },
    width: 1.7,
    thickness: 0.08,
  },
  eyelets: {
    upper: { x: 0.6, y: UPPER_TOP },
    lower: { x: TRENCH.maxX + 0.05, y: LOW_TOP },
  },
  // 廣場掛布: hangs from the safe deck over the yard, hiding the low eyelet; its back shows the old route map.
  cover: {
    name: '廣場掛布',
    hingeY: 2.9,
    minX: 1.95,
    maxX: 2.75,
    bottomY: 0.75,
    z: 0.45,
    // ≈166°: nearly upright once open (was 2.45, which slanted back through the actor, §16 item 16).
    openAngle: 2.9,
    triggers: [{ minX: 1.9, maxX: 2.8, y: UPPER_TOP }],
    handles: [{ x: 2.5, y: UPPER_TOP }],
  },
  // 送貨架: rests across the cart lane under the station; the bridge lifts it through a pulley.
  rack: {
    name: '送貨架',
    check: { x: 1.1, y: UPPER_TOP, radius: 0.4 },
    minX: -4.3,
    maxX: -3.4,
    restY: LOW_TOP,
    lift: 0.65,
    z: -1.45,
    pulley: { x: -2.85, y: 1.75, z: -1.45 },
  },
  // Not reached by walking: the level ends when the basket is received (delivery.receive).
  exit: { x: 4.75, y: UPPER_TOP, region: 'dock', halfWidth: 0.35 },
  lines: {
    opening: '穿過曬布巷的送布口，來到百衲布廣場。收件台在右邊。',
    winTitle: '布籃送到了百衲布廣場',
    winLine: '小車跑過承托板，布籃升上收件台。第一章的補運線接成一條。',
    anchors: ['安全平臺上扣眼', '右下低扣眼', '只縫左站（垂下）'],
    threadLower: '布改接到右下的低扣眼，越過溝槽斜斜搭成一道坡。',
    win: '領收布籃。小車把補丁送到了，四段路接成一條每天都能走的補運線。',
  },
  // Only talks (H01 §17.7, §18.40); the scenery draws them. Letters come in stage 2 (§18.39).
  residents: [
    {
      id: 'plaza-tailor',
      name: '老裁縫',
      at: { x: 5.98, y: UPPER_TOP, z: -0.77 },
      inScene: true,
      // Short of the door beside them (plaza-east, 5.7…), so F there is only the door.
      from: { x: 5.3, y: UPPER_TOP },
      reach: 0.38,
      lines: {
        first: '你師傅每天傍晚都從這裡經過，往河邊走。那天也是。',
        thanks: '小車好久沒來了。只要收件台亮起燈，我這裡就看得見。',
        after: '布籃送到了，我這把剪刀又有事做了。從這扇門往下走就是河階，渡口在下面。',
      },
    },
  ],
  // 線團鼠 (H01 §15.5, piece 4): peeks out by the station sign, runs down the stairs, then jumps the
  // trench into the yard toward the river sound. Its last spot is clear of the board and the ticket.
  // Befriend it before receiving the basket (or stay to look around after the win).
  critter: {
    id: 'plaza-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -3.3, y: STATION_TOP },
      // Past the foot of the stairs (they end at −0.62), short of the trench (0.8).
      { x: -0.1, y: LOW_TOP },
      { x: 3.6, y: LOW_TOP },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠從站牌後面探出頭，一看到你就沿著台階往下層跑。',
      '線團鼠跳過溝槽，跑到右下的空地去了。紅線掛在溝槽上晃呀晃。',
    ],
    doneText: '線團鼠趴在空地上，豎起耳朵聽溝壁後面的水聲，腳邊的一段線一直往河那邊延伸。你把它捲回牠背上的線團。',
    yarn: { part: 4, line: '廣場的老裁縫說，師傅每天傍晚都從這裡經過，往河邊走。' },
  },
  // H05 §13 (option A): the plank walk beside the cart track, reached from the low floor past the foot
  // of the stairs. It runs left under the station (shut off from the front by the stairs) to the cart's
  // stop, and ends at 0.6, short of the trench (0.8): no way round the board. One find there.
  backLayer: {
    name: '軌道邊的木板道',
    kind: 'lane',
    front: '廣場前面',
    blocked: '在軌道邊的木板道上碰不到布橋和機關。按 S（或 ↓）回到前面。',
    z: -1.1,
    solids: [{ minX: -5.6, maxX: 0.7, top: LOW_TOP, bottom: -1.2, region: 'back', style: 'floor' }],
    // Right end kept inside the portal's reach (0.25 ± 0.3), so S works from the very end too.
    bounds: { minX: -5.3, maxX: 0.5 },
    portal: { x: 0.25, y: LOW_TOP, reach: 0.3 },
    zoom: 1.1,
    // Height kept under the station deck (bottom 2.0), so the deck and the patcher above never fade.
    room: { minX: -5.6, maxX: 0.7, height: 1.15 },
  },
  toggles: [
    {
      id: 'board',
      name: '承托板',
      label: '放倒承托板',
      spot: { x: 2.5, y: LOW_TOP, radius: 0.45 },
      adds: { minX: TRENCH.minX, maxX: TRENCH.maxX, top: LOW_TOP, bottom: 0.3, region: 'low', style: 'floor' },
      doneText: '承托板倒下來，剛好卡進溝槽，軌道連成一線。板子原本靠著的溝壁露出一道縫，透出藍綠色的光。',
      badge: true,
      visual: 'board',
      art: { minX: TRENCH.minX, maxX: TRENCH.maxX, top: LOW_TOP + 1.2, bottom: LOW_TOP, z: -0.25 },
    },
    {
      id: 'station',
      name: '收件台',
      label: '啟動收件台',
      spot: { x: 4.0, y: UPPER_TOP, radius: 0.45 },
      doneText: '收件台的燈亮了。',
      badge: true,
      visual: 'lamp',
    },
    {
      id: 'receive',
      name: '布籃',
      label: '領收布籃',
      spot: { x: 4.75, y: UPPER_TOP, radius: 0.4 },
      doneText: '領收布籃。小車把補丁送到了，四段路接成一條每天都能走的補運線。',
      visual: 'basket',
    },
    {
      id: 'ticket',
      name: '舊布票',
      label: '翻看舊布票',
      spot: { x: 5.55, y: LOW_TOP, radius: 0.4 },
      doneText: '翻過舊布票。背面的縫樣，和舊被單谷右岸掛布的內側一模一樣。',
      optional: true,
      collect: 'plaza-ticket',
      visual: 'ticket',
      art: { minX: 5.35, maxX: 5.8, top: 1.55, bottom: 1.0, z: -0.6 },
    },
    {
      // 探索: the board leaned on the trench wall; once it is laid, a crack in the wall shows river light.
      id: 'riverStone',
      name: '溝壁縫裡的河石',
      label: '從溝壁縫裡撿起石頭',
      spot: { x: TRENCH.maxX + 0.15, y: LOW_TOP, radius: 0.2 },
      needs: 'board',
      waitHint: '承托板還靠在溝壁上',
      missing: '承托板斜靠在溝壁上，板子後面好像有水聲。',
      doneText: '板子倒下後，溝壁露出一道縫，透出藍綠色的光，還聽得到水聲。撿起一顆被河水磨圓的小石頭。廣場底下有一條河。',
      optional: true,
      curio: true,
      collect: 'plaza-river-stone',
      visual: 'curio',
      // Partly behind the red cloth edge and the ring (H05 §11.4): the glint sits higher and further front.
      look: { shape: 'bead', color: '#3f6f86', z: -0.3, appears: true, glintY: 0.55, glintZ: 0.3 },
    },
    {
      // 探索: the dock lamp lights up the hut door, where a corner of an old sign leans. Must be taken
      // before the basket is received (the level ends there).
      id: 'oldSign',
      name: '小屋門邊的舊站牌',
      label: '看看門邊的舊站牌',
      // Narrowed (was 5.5 ± 0.3) to stay clear of the hut door to 05 (5.7…5.95, H01 §18.28).
      spot: { x: 5.4, y: UPPER_TOP, radius: 0.25 },
      needs: 'station',
      waitHint: '小屋門口太暗了',
      missing: '收件台小屋的門口黑黑的，好像靠著一塊板子。先把收件台的燈點亮。',
      doneText: '燈照亮了小屋門口，門邊靠著一塊舊站牌的一角，上面寫著「往襯裡．渡口」，箭頭朝下。',
      optional: true,
      curio: true,
      collect: 'plaza-old-sign',
      visual: 'curio',
      // The model has no lettering (H05 §11.4): the words are drawn by the program above the arrow.
      look: { shape: 'card', color: '#d9c7a3', z: -0.75, label: '往襯裡．渡口' },
    },
    {
      // Back layer (H05 §13): under the station, at the cart's stop. A trace of the master (H01 §17.7):
      // the tally he kept of evenings walked to the river, stopped halfway, and the crossed-pins window.
      id: 'laneChalk',
      name: '枕木上的粉筆記號',
      label: '看看枕木上的粉筆記號',
      spot: { x: -4.75, y: LOW_TOP, radius: 0.35 },
      missing: '',
      doneText: '小車停靠處的枕木上，有人用粉筆畫了一排「正」字，畫到一半就停了。最後一筆旁邊畫著兩根交叉的針，像一扇歪窗，箭頭指向河那邊。',
      optional: true,
      curio: true,
      collect: 'plaza-lane-chalk',
      visual: 'curio',
      look: { shape: 'card', color: '#ece4cf', z: -1.32, glintY: 0.35 },
      layer: 1,
    },
  ],
  patcher: {
    at: { x: -4.7, y: 2.3, z: -0.55 },
    line: '舊路圖上畫著缺的那塊承托板。小車只認接好的軌道，收件台也得有人點燈。',
    after: { when: 'won', line: '送到了。找回來的補丁，我一塊塊縫上新站牌。' },
    sign: { x: -3.9, y: 2.3, z: -0.75 },
  },
  delivery: {
    requires: ['latched', 'flipped', 'board', 'station'],
    receive: 'receive',
    cartSeconds: 4,
    liftSeconds: 1.6,
    track: { fromX: -5.2, toX: 4.75, y: LOW_TOP, z: -1.45, gap: TRENCH },
    basket: { fromY: LOW_TOP + 0.3, toY: UPPER_TOP + 0.05 },
  },
  decor: [
    { kind: 'drying-line', x: -4.6, y: 3.9, w: 2.4, h: 0, z: -1.0 },
    // 收件台的小屋門框 on the dock.
    { kind: 'doorframe', x: 5.5, y: UPPER_TOP, w: 0.7, h: 1.3, z: -0.9 },
  ],
};
