import type { LevelData } from './types';

/**
 * 補丁工坊 — greybox per docs/H01 §04.3 (starting values; tune by playtest, then freeze for art).
 * Upper: left bank and a thin right platform at Y 2.5. Lower: one floor at Y 0.42 that runs
 * under the right platform to the back door and exit.
 */
const TOP = 2.5;
const FLOOR = 0.42;
const PLATFORM_BOTTOM = 2.2;

export const patchShop: LevelData = {
  id: 'patch-shop',
  name: '補丁工坊',
  kicker: '第二段 · 補丁工坊（灰盒）',
  usesAssetManifest: false,
  solids: [
    { minX: -6.4, maxX: -2.05, top: TOP, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: 2.05, maxX: 5.8, top: TOP, bottom: PLATFORM_BOTTOM, region: 'right', style: 'platform' },
    { minX: -2.05, maxX: 5.8, top: FLOOR, bottom: -1.2, region: 'valley', style: 'floor' },
    { minX: 5.8, maxX: 6.4, top: 3.9, bottom: -1.2, style: 'wall' },
  ],
  bounds: { minX: -5.6, maxX: 5.62 },
  depth: { back: -1.4, front: 0.7 },
  spawn: { x: -4.5, y: TOP },
  // Revisit: the ramp down to the back door, the road 01 ↔ 03 (H01 §18.24).
  mendedAnchor: 'lower',
  lines: { opening: '走過舊被單谷的布橋，來到補丁工坊。工坊的後門通往城裡。' },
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
  cover: {
    name: '覆布',
    hingeY: TOP,
    minX: 1.42,
    maxX: 2.04,
    bottomY: 0.3,
    z: 0.55,
    // ≈166°: nearly upright once open (was 2.45, which slanted back through the actor, §16 item 16).
    openAngle: 2.9,
    triggers: [
      // Upper: the cover's pull cord ends at a toggle on the platform.
      { minX: 3.4, maxX: 4.2, y: TOP },
      // Lower: auxiliary rope for players who dropped down early.
      { minX: 1.3, maxX: 1.9, y: FLOOR },
    ],
    handles: [
      { x: 3.8, y: TOP },
      { x: 1.6, y: FLOOR },
    ],
  },
  exit: {
    x: 5.3,
    y: FLOOR,
    region: 'valley',
    halfWidth: 0.35,
    // Back door at X 4.5, sealed from the floor up to the platform's underside.
    gate: { minX: 4.2, maxX: 4.8, top: PLATFORM_BOTTOM, bottom: FLOOR, style: 'wall' },
  },
  rack: {
    check: { x: 2.75, y: TOP, radius: 0.4 },
    minX: 2.45,
    maxX: 3.35,
    restY: TOP,
    lift: 1.0,
    z: -0.55,
    pulley: { x: 2.25, y: 4.0, z: -0.55 },
  },
  doorBar: { x: 3.65, y: FLOOR, radius: 0.4, openSeconds: 1.2 },
  sample: {
    minX: -0.45,
    maxX: 0.45,
    minY: 1.2,
    maxY: 1.8,
    at: { x: 0, y: 1.4, z: -0.6 },
  },
  patcher: {
    at: { x: 5.1, y: 2.5, z: -0.6 },
    line: '工具架要拉到頂，止回扣才咬得住。布橋收得夠緊，滑輪自己會把它抬上來。',
    after: { when: 'latched', line: '扣住了！空線軸我先擺上去。下層的門栓就交給你了。', moveTo: 3.75 },
    placesSpool: true,
  },
  cartTrial: { x: 2.6, y: 0.42, z: -0.75, distance: 0.9 },
  // H01 §17.7, §18.11, §18.13: the patcher's errand. They stand where the patcher model stands (and
  // walk to the rack with it). The errand is in the back workroom (phase E): the tape measure there.
  residents: [
    {
      id: 'shop-patcher',
      name: '補丁匠',
      at: { x: 5.1, y: 2.5, z: -0.6 },
      follows: 'patcher',
      reach: 0.75,
      quest: { wants: 'shop-tape', itemName: '捲尺' },
      lines: {
        first: '我把捲尺忘在後面的小工作間了。左岸布簾那裡按 W 就能進去，檯子上那卷就是。',
        waiting: '捲尺在後面工作間的檯子上。左岸布簾那裡按 W 進去，按 S 出來。',
        done: '對，就是這卷！你收著，量布用得到。工作台我來顧。',
        already: '你身上那卷捲尺……是我忘在工作間的那卷！你收著，量布用得到。工作台我來顧。',
        thanks: '工作台又轉起來了。工作間牆上那個舊針插是你師傅的，兩根斜針是他出門前插的，誰也沒動過。',
        after: '後門開了，工作台也轉著。你師傅插在針插上的兩根斜針，交叉起來像一扇歪窗。',
      },
      change: { kind: 'workbench', x: 4.35, y: 2.5, z: -0.8 },
    },
  ],
  // 線團鼠 (H01 §15.5, piece 2): got here first; runs down to the lower floor, then up to the patcher's
  // pin cushion on the right platform. Its last spot sits between the cover cord and the sewing box.
  critter: {
    id: 'shop-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -2.7, y: TOP },
      { x: -0.6, y: FLOOR },
      { x: 4.55, y: TOP },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠比你先到了工坊。一看到你，牠又拖著紅線鑽下下層去了。',
      '線團鼠從下層的木箱跳上右平台，往補丁匠的針插那邊跑去了。',
    ],
    doneText: '線團鼠蹲在補丁匠的針插旁，嘴裡叼著一段剛拆下來的線。你把它捲回牠背上的線團。',
    yarn: { part: 2, line: '工坊的針插上還留著師傅試縫的針腳，這段線就是從那裡拆下來的。' },
  },
  // H01 §18.13: a small workroom behind the left bank, through the curtain beside the spool stall.
  // Optional only: the patcher's tape measure and the master's old pincushion. Nothing on the main
  // line is here, and nothing here touches the cloth or the mechanisms.
  backLayer: {
    name: '後面的小工作間',
    z: -1.15,
    solids: [{ minX: -5.35, maxX: -2.45, top: TOP, bottom: -1.2, region: 'back', style: 'floor' }],
    bounds: { minX: -5.1, maxX: -2.7 },
    portal: { x: -3.35, y: TOP, reach: 0.32 },
    zoom: 1.12,
    room: { minX: -5.35, maxX: -2.45, height: 1.5 },
  },
  toggles: [
    {
      // 探索: pinned under the rack's bottom rail; free only while the bridge holds the rack up.
      id: 'thimble',
      name: '架底頂針',
      label: '撿起架底的頂針',
      spot: { x: 3.25, y: TOP, radius: 0.2 },
      needsState: 'rackUp',
      waitHint: '架子還壓著',
      missing: '工具架最底下的木條壓著一枚頂針。把架子抬到頂，它就鬆開了。',
      doneText: '撿起一枚銅頂針，內側刻著小字：「襯裡渡口．借用」。原來工坊以前也替河那邊補東西。',
      optional: true,
      curio: true,
      collect: 'shop-thimble',
      visual: 'curio',
      look: { shape: 'thimble', color: '#c9a04a', z: -0.55 },
    },
    {
      // 探索: the patcher sits on it until the rack is latched and they step over to the rack.
      id: 'sewingBox',
      name: '補丁匠的針線盒',
      label: '打開補丁匠的針線盒',
      spot: { x: 5.2, y: TOP, radius: 0.35 },
      needsState: 'latched',
      waitHint: '補丁匠正坐在上面',
      missing: '補丁匠正坐在一個針線盒上忙著。等工具架扣住、補丁匠走開再來看看。',
      doneText: '針線盒蓋子內側夾著一張城市草圖：上排四站、下排四站，只用一條紅線串起來。',
      optional: true,
      curio: true,
      collect: 'shop-sewing-box',
      visual: 'curio',
      look: { shape: 'box', color: '#8e3423', z: -0.75 },
    },
    {
      // Back layer (H01 §18.13): the patcher's errand. Left on the workroom bench.
      id: 'backTape',
      name: '補丁匠的捲尺',
      label: '拿起檯子上的捲尺',
      spot: { x: -4.55, y: TOP, radius: 0.35 },
      missing: '',
      doneText: '一卷布面捲尺，刻度停在一尺半。補丁匠量完最後一塊布，就把它忘在工作間了。',
      optional: true,
      curio: true,
      collect: 'shop-tape',
      visual: 'curio',
      look: { shape: 'bead', color: '#e2c27a', z: -1.35 },
      layer: 1,
    },
    {
      // Back layer: something the master left (H01 §17.7 師傅的痕跡: the pincushion's two slanted pins).
      id: 'backPincushion',
      name: '師傅的舊針插',
      label: '看看牆上的舊針插',
      spot: { x: -3.0, y: TOP, radius: 0.32 },
      missing: '',
      doneText: '牆上的舊針插斜插著兩根針，交叉成一扇歪窗的形狀。背面縫著師傅的針腳，和你身上的紅線一樣。',
      optional: true,
      curio: true,
      collect: 'shop-pincushion',
      visual: 'curio',
      look: { shape: 'button', color: '#a8352a', z: -1.4, glintY: 0.75 },
      layer: 1,
    },
  ],
};
