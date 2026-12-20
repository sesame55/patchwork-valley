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
export type RegionTag =
  | 'left'
  | 'right'
  | 'valley'
  // 雙層曬布巷
  | 'alley'
  | 'rack'
  | 'stairs'
  | 'pit'
  | 'high'
  | 'low'
  // 百衲布廣場
  | 'station'
  | 'trench'
  | 'yard'
  | 'safe'
  | 'dock';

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
  style: 'bank' | 'floor' | 'platform' | 'wall' | 'wood';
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
  /** Uses manifest.json `scene` (舊被單谷); other levels read `levels[id]` static + props models. */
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
  /** Hanging cloth that hides the low eyelet until flipped. Without one, the low eyelet is open from the start. */
  cover?: {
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
  /**
   * Exit: reaching it while unlocked wins. The gate (if any) is a wall until the exit is open.
   * With `requires`, the exit opens once every listed toggle is done.
   */
  exit: Vec2 & {
    region: RegionTag;
    halfWidth: number;
    gate?: Solid;
    requires?: string[];
  };
  /** Generic F mechanisms (level 3 on): each can remove a gate, give or need an item. */
  toggles?: Toggle[];
  /** Level-specific messages (levels 1–2 keep their built-in text). */
  lines?: {
    /** After threading the low eyelet (without the “拆下…” prefix). */
    threadLower?: string;
    /** On reaching the exit. */
    win?: string;
    /** Win card title and line. */
    winTitle?: string;
    winLine?: string;
    /** Anchor badge text: [upper, lower, hanging]. */
    anchors?: [string, string, string];
  };
  /**
   * 補丁匠 (H01 §02.1): a resident behind the play plane who says one line when the player is near.
   * `after` replaces the line once `when` holds; with `moveTo` they walk there at that moment.
   */
  patcher?: {
    at: { x: number; y: number; z: number };
    line: string;
    after?: { when: 'latched' | 'won'; line: string; moveTo?: number };
    /** Level 2: an empty spool appears on the rack once latched. */
    placesSpool?: boolean;
    /** Level 4: the new station sign with one cell per collectible. */
    sign?: { x: number; y: number; z: number };
  };
  /** Level 2: the delivery cart tries a few steps on the lower floor while the back door opens. */
  cartTrial?: { x: number; y: number; z: number; distance: number };
  /** Background props drawn behind the play plane (greybox decor). */
  decor?: Decor[];
  /**
   * Level 4: the delivery cart. Starts once (never again until R) when every condition holds:
   * 'latched' (rack check), 'flipped' (cover), or a toggle id. Then the basket rises;
   * F on the `receive` toggle afterwards wins the level.
   */
  delivery?: {
    requires: string[];
    receive: string;
    cartSeconds: number;
    liftSeconds: number;
    /** Rear lane behind the play plane. */
    track: { fromX: number; toX: number; y: number; z: number; gap?: Range };
    basket: { fromY: number; toY: number };
  };
  /** Level 1: touching the ring on the valley floor opens the exit. */
  touchLatch?: Spot;
  /** Level 2: a tool rack lifted by bridge tension through a pulley, held by a check latch (F). */
  rack?: {
    /** Display name (default 工具架; level 4 送貨架). */
    name?: string;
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

/** A mechanism operated with F at a spot. Done states persist until R. */
export interface Toggle {
  id: string;
  /** Short name for badges, e.g. “床單”. */
  name: string;
  /** Verb phrase for hints, e.g. “夾起床單”. */
  label: string;
  spot: Spot;
  /** Wall removed once done. */
  gate?: Solid;
  /** Ground added once done (e.g. a board laid over a trench). */
  adds?: Solid;
  /** Progress id recorded when done (patch board collectibles). */
  collect?: string;
  /** Toggle id that must be done first (an item the player carries). */
  needs?: string;
  /** Shown when F is pressed before `needs` is met. */
  missing?: string;
  doneText: string;
  /** Side content: not needed for the exit. */
  optional?: boolean;
  /** Show a HUD badge with its state. */
  badge?: boolean;
  /** How the placeholder renders it. */
  visual: 'sheet' | 'pad' | 'seat' | 'pickup' | 'board' | 'lamp' | 'ticket' | 'basket';
  /** Visual anchor (defaults to the spot); for sheets, the hanging cloth's x range and top. */
  art?: { minX: number; maxX: number; top: number; bottom: number; z: number };
}

export interface Decor {
  kind: 'drying-line' | 'doorframe' | 'window' | 'track';
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
}
