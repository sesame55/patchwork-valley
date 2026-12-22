import type { LevelData, Solid } from './types';

/**
 * Level 3 · 雙層曬布巷 (H01 §05), greybox.
 *
 * Side view, left to right:
 *   左側巷口 (alley, spawn) → short step → 中央維修架 (rack, cloth root)
 *   → permanent stairs down to 下方調整區 (pit, template) → back up to the rack.
 *   One cloth, two eyelets: upper (key 1) on the 右上曬布架 (high) for a bridge,
 *   lower (key 2) at the 右下送布口 (low) for a ramp. No cover: both are visible from the start.
 *
 * The low path is blocked twice: a guardrail (cleared by laying the 布橋墊 from the low side)
 * and a long sheet hanging from the high rack (cleared by clipping it up from the high side).
 * The exit opens when both are done, in either order. Both stay done until R.
 *
 * Heights are picked so the pit wall (0.68) and the guardrail can't be jumped (jump ≈ 0.62),
 * and so falling off any edge lands somewhere with a walkable way back to the rack.
 */

const RACK_TOP = 2.3;
const PIT_TOP = 0.42;
const LOW_TOP = 1.1;
const HIGH_TOP = 3.4;

/** Permanent stairs from the rack down into the pit: 9 steps, each rise < STEP_UP. */
const STAIR_LEFT = -2.6;
const STAIR_W = 0.22;
const STAIR_COUNT = 9;
const STAIR_RISE = (RACK_TOP - PIT_TOP) / (STAIR_COUNT + 1);
const stairs: Solid[] = Array.from({ length: STAIR_COUNT }, (_, k) => ({
  minX: STAIR_LEFT + k * STAIR_W,
  maxX: STAIR_LEFT + (k + 1) * STAIR_W,
  top: Math.round((RACK_TOP - (k + 1) * STAIR_RISE) * 1000) / 1000,
  bottom: -1.2,
  region: 'stairs',
  style: 'wood',
}));
const STAIR_RIGHT = STAIR_LEFT + STAIR_COUNT * STAIR_W; // -0.62

export const laundryLane: LevelData = {
  id: 'laundry-lane',
  name: '雙層曬布巷',
  kicker: '第三段 · 雙層曬布巷（灰盒）',
  usesAssetManifest: false,
  solids: [
    // 左側巷口: spawn ground.
    { minX: -6.4, maxX: -4.4, top: 1.9, bottom: -1.2, region: 'alley', style: 'bank' },
    // 短梯: one step between the alley and the rack (both ways).
    { minX: -4.4, maxX: -4.1, top: 2.1, bottom: -1.2, region: 'alley', style: 'wood' },
    // 中央維修架: the cloth root at its right edge.
    { minX: -4.1, maxX: STAIR_LEFT, top: RACK_TOP, bottom: -1.2, region: 'rack', style: 'wood' },
    ...stairs,
    // 下方調整區: where a removed bridge or ramp drops you.
    { minX: STAIR_RIGHT, maxX: 1.6, top: PIT_TOP, bottom: -1.2, region: 'pit', style: 'floor' },
    // 右下送布口: low path to the exit.
    { minX: 1.6, maxX: 6.4, top: LOW_TOP, bottom: -1.2, region: 'low', style: 'bank' },
    // 右上曬布架: high deck; its left edge hangs over the pit so a drop never skips the low gates.
    { minX: 1.0, maxX: 6.4, top: HIGH_TOP, bottom: 3.1, region: 'high', style: 'platform' },
  ],
  bounds: { minX: -5.95, maxX: 5.95 },
  depth: { back: -1.4, front: 0.7 },
  spawn: { x: -5.4, y: 1.9 },
  // Revisit: the ramp down to the 送布口, the road 02 ↔ 04 (H01 §18.24).
  mendedAnchor: 'lower',
  cloth: {
    root: { x: STAIR_LEFT, y: RACK_TOP },
    hangEnd: { x: -2.42, y: 1.05 },
    width: 1.7,
    thickness: 0.08,
  },
  eyelets: {
    upper: { x: 1.0, y: HIGH_TOP },
    lower: { x: 1.6, y: LOW_TOP },
  },
  exit: { x: 5.6, y: LOW_TOP, region: 'low', halfWidth: 0.35, requires: ['sheet', 'pad'] },
  lines: {
    opening: '從補丁工坊的後門出來，是一條上下兩層的曬布巷。',
    winTitle: '走出了雙層曬布巷',
    winLine: '曬布重新掛起，兩戶又能互送布了。',
    anchors: ['高處上扣眼', '送布口低扣眼', '只縫中央架（垂下）'],
    threadLower: '布改接到送布口的低扣眼，從中央架斜斜搭成一道坡。',
    win: '走出送布口。床單夾回高處，布橋墊鋪在護欄上，兩戶又能互送布了。',
  },
  // Only talks (H01 §17.7, §18.40); the scenery draws them. Letters come in stage 2 (§18.39).
  residents: [
    {
      id: 'lane-neighbor',
      name: '曬布鄰居',
      at: { x: 3.87, y: LOW_TOP, z: -0.31 },
      inScene: true,
      reach: 0.5,
      lines: {
        first: '風把布吹到誰家，誰就幫忙收著。巷子裡一直都是這樣。',
        thanks: '送布口讓床單擋住好一陣子了。等路通了，晾好的布就能送去廣場。',
        after: '巷子通了。晾好的布，今天就送到廣場去。',
      },
    },
  ],
  // 線團鼠 (H01 §15.5, piece 3): waits on the rack, slips down the stairs into the pit, then a gust
  // blows it up onto the high drying deck (left of the sheet clip, right of the upper eyelet).
  critter: {
    id: 'lane-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -3.4, y: RACK_TOP },
      { x: -0.1, y: PIT_TOP },
      { x: 2.4, y: HIGH_TOP },
    ],
    trigger: 1.0,
    z: -0.3,
    flee: [
      '線團鼠已經在中央架上等你了。一看到你，牠就順著台階溜進下方調整區。',
      '一陣風吹過，線團鼠抓著紅線，被吹上了右上的曬布架。',
    ],
    doneText: '線團鼠在曬布架上扯著一段線，線上沾著鄰居家花布的顏色。你把它捲回牠背上的線團。',
    yarn: { part: 3, line: '線被風吹上曬布架，染上了鄰居家的花色。' },
  },
  toggles: [
    {
      id: 'sheet',
      name: '床單',
      label: '把床單夾到上方',
      spot: { x: 4.2, y: HIGH_TOP, radius: 0.4 },
      // The long sheet hangs from the high deck to the low floor, closing the low path.
      gate: { minX: 4.6, maxX: 4.75, top: 3.1, bottom: LOW_TOP, style: 'wall' },
      doneText: '木夾扣喀一聲咬住，長床單收到曬布架上方。',
      badge: true,
      visual: 'sheet',
      art: { minX: 4.4, maxX: 4.95, top: 3.1, bottom: LOW_TOP + 0.05, z: 0.05 },
    },
    {
      id: 'pad',
      name: '布橋墊',
      label: '放下布橋墊',
      spot: { x: 3.0, y: LOW_TOP, radius: 0.4 },
      // Guardrail over the carrying trough; the pad folds down over it into a walkway.
      gate: { minX: 3.3, maxX: 3.45, top: 1.95, bottom: LOW_TOP, style: 'wall' },
      doneText: '布橋墊從護欄上翻落，鋪平在搬運槽上。',
      badge: true,
      visual: 'pad',
      art: { minX: 3.25, maxX: 3.95, top: 1.95, bottom: LOW_TOP, z: 0 },
    },
    {
      id: 'template',
      name: '布夾樣板',
      label: '撿起布夾樣板',
      spot: { x: 0.55, y: PIT_TOP, radius: 0.35 },
      doneText: '撿起布夾樣板，收進布袋。上面的空夾座也許用得到。',
      optional: true,
      visual: 'pickup',
    },
    {
      id: 'seat',
      name: '空夾座',
      label: '補上布夾',
      spot: { x: 5.35, y: HIGH_TOP, radius: 0.4 },
      needs: 'template',
      missing: '空夾座少了一個夾子。下方調整區好像掉了一片布夾樣板。',
      doneText: '照樣板補上布夾。另一幅花布被拉平，看得見對面人家的窗和補丁。',
      optional: true,
      collect: 'lane-seat',
      visual: 'seat',
      art: { minX: 2.6, maxX: 5.8, top: 5.1, bottom: 3.7, z: -1.1 },
    },
    {
      // 探索: in the gap of the second stair, covered while the cloth hangs down over the stairs.
      id: 'dyeThread',
      name: '台階縫的染色線頭',
      label: '拉出台階縫裡的線頭',
      spot: { x: STAIR_LEFT + 1.5 * STAIR_W, y: stairs[1].top, radius: 0.15 },
      needsState: 'lifted',
      waitHint: '布蓋著台階',
      missing: '垂下來的布蓋住了這一階，縫裡好像卡著什麼。把布接到扣眼上，台階就露出來了。',
      doneText: '台階縫裡卡著一截紫紅色的線頭，摸起來還溫溫的，像剛從染缸撈起來。曬布巷底下，好像還有一層。',
      optional: true,
      curio: true,
      collect: 'lane-dye-thread',
      visual: 'curio',
      // The ramp sags over this stair: the glint floats above the cloth, in front of it (H04 §11.4).
      look: { shape: 'bead', color: '#7a3b5a', z: 0.25, glintY: 0.75, glintZ: 0.75 },
    },
    {
      // 探索: once both gates are cleared the neighbour leaves a parcel at their door on the low path.
      id: 'parcel',
      name: '鄰居回送的布包',
      label: '收下門口的布包',
      spot: { x: 2.25, y: LOW_TOP, radius: 0.35 },
      needsState: 'unlocked',
      waitHint: '門口還空著',
      missing: '門口空空的。住在這裡的人，在等對面把布送過來。',
      doneText: '鄰居在門口留了一個布包，裡面是一小捲補好的窗花布和一張紙條：「謝謝你把路接通。」',
      optional: true,
      curio: true,
      collect: 'lane-parcel',
      visual: 'curio',
      look: { shape: 'box', color: '#c9a46a', z: -0.6, appears: true },
    },
  ],
  decor: [
    // 高處曬布線 (behind the high deck) and the alley's line.
    { kind: 'drying-line', x: 3.75, y: 5.15, w: 3.7, h: 0, z: -1.1 },
    { kind: 'drying-line', x: -5.2, y: 3.6, w: 1.8, h: 0, z: -1.0 },
    // 住家門框 at the low path, visible from the start.
    { kind: 'doorframe', x: 2.25, y: LOW_TOP, w: 0.75, h: 1.45, z: -0.9 },
    // 對面人家的窗 (revealed once the seat is fixed).
    { kind: 'window', x: 4.2, y: 4.0, w: 0.9, h: 0.8, z: -1.3 },
    // 舊軌道 along the low floor.
    { kind: 'track', x: 3.9, y: LOW_TOP, w: 4.4, h: 0, z: -0.35 },
  ],
};
