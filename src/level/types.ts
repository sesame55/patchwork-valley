/** World coordinates: X to the right, Y up, Z toward the camera. Play happens on the Z = 0 plane. */
export interface Vec2 {
  x: number;
  y: number;
}

export interface Range {
  minX: number;
  maxX: number;
}

/** Where the player stands; guidance and win checks read it. */
export type RegionTag = 'left' | 'right' | 'valley';

/**
 * Axis-aligned block in the play plane. Its top is a walkable surface, its sides are walls,
 * its underside is a ceiling. Rendering reads `style`; gameplay never reads models.
 */
export interface Solid {
  minX: number;
  maxX: number;
  top: number;
  bottom: number;
  region?: RegionTag;
  style: 'bank' | 'floor' | 'platform' | 'wall';
}

/** A spot the player can operate with F (or that triggers on touch). */
export interface Spot {
  x: number;
  /** Surface height the player stands on to use it. */
  y: number;
  radius: number;
}

/** Where the cover can be flipped from: a stretch of a given surface. */
export interface Zone extends Range {
  y: number;
}

export interface LevelData {
  id: string;
  name: string;
  /** Short label under the title, e.g. “第一段 · 舊被單谷”. */
  kicker: string;
  /** Load art from public/assets/manifest.json (only the first level for now). */
  usesAssetManifest: boolean;
  solids: Solid[];
  /** Horizontal limits for the player. */
  bounds: Range;
  /** Depth of the scenery blocks (Z). The cloth and actor stay at Z = 0. */
  depth: { back: number; front: number };
  spawn: Vec2;
  cloth: {
    /** The end already stitched to the left bank. Never moves. */
    root: Vec2;
    /** Where the loose end rests when no eyelet holds it. */
    hangEnd: Vec2;
    width: number;
    thickness: number;
  };
  eyelets: {
    /** Holds the cloth as a bridge. */
    upper: Vec2;
    /** Hidden behind the cover; holds the cloth as a ramp. */
    lower: Vec2;
  };
  /** Hanging cloth that hides the low eyelet until flipped. */
  cover: {
    name: string;
    hingeY: number;
    minX: number;
    maxX: number;
    bottomY: number;
    z: number;
    /** Angle (radians, around X) once flipped up. */
    openAngle: number;
    /** Where it can be flipped from. */
    triggers: Zone[];
    /** Optional pull handle drawn on a trigger (level 2: cord along the platform, valley rope). */
    handles?: Vec2[];
  };
  /** Exit: reaching it while unlocked wins. The gate is a wall until the exit is open. */
  exit: Vec2 & {
    region: RegionTag;
    halfWidth: number;
    gate: Solid;
  };
  /** Level 1: touching the ring on the valley floor opens the exit. */
  touchLatch?: Spot;
  /** Level 2: a tool rack lifted by bridge tension through a pulley, held by a check latch (F). */
  rack?: {
    check: Spot;
    /** Rack visual: x range and resting height, behind the play plane. */
    minX: number;
    maxX: number;
    restY: number;
    lift: number;
    z: number;
    pulley: { x: number; y: number; z: number };
  };
  /** Level 2: a door bar (F) that needs the rack held and the low eyelet stitched. */
  doorBar?: Spot & { openSeconds: number };
  /** Level 2 side path: a sample patch only reachable from a slack bridge. */
  sample?: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    /** Visual position (behind the play plane). */
    at: { x: number; y: number; z: number };
  };
}
