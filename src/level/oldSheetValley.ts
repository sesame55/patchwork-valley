import type { LevelData } from './types';

/**
 * 舊被單谷 — every gameplay position lives here.
 * Art can be swapped or rescaled without touching the game flow: move these numbers instead.
 * The placeholder actor is about 0.9 units tall.
 */
export const oldSheetValley: LevelData = {
  name: '舊被單谷',
  bankTop: 2.5,
  valleyFloor: 0.42,
  leftBank: { minX: -6.4, maxX: -2.055 },
  rightBank: { minX: 2.05, maxX: 6.4 },
  bounds: { minX: -5.95, maxX: 5.95 },
  depth: { back: -1.4, front: 0.7 },
  spawn: { x: -4.5, y: 2.5 },
  cloth: {
    root: { x: -2.06, y: 2.5 },
    hangEnd: { x: -1.72, y: 0.78 },
    width: 0.9,
    thickness: 0.05,
  },
  eyelets: {
    upper: { x: 2.06, y: 2.5 },
    lower: { x: 1.99, y: 0.5 },
  },
  flap: {
    hingeY: 2.5,
    minX: 1.42,
    maxX: 2.04,
    bottomY: 0.3,
    z: 0.55,
    openAngle: 2.45,
    triggerTop: { minX: 2.05, maxX: 3.2 },
    triggerBottom: { minX: 1.15, maxX: 1.95 },
  },
  latch: { x: -0.5, y: 0.42, radius: 0.3 },
  exit: { x: 5.3, y: 2.5, halfWidth: 0.35 },
};
