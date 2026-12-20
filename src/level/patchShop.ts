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
    openAngle: 2.45,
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
};
