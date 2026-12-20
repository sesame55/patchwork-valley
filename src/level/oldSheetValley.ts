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
    openAngle: 2.45,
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
};
