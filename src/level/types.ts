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
  // 2.5D back layer (H01 §18.13)
  | 'back'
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
  | 'roof'
  // 百衲布廣場
  | 'station'
  | 'trench'
  | 'yard'
  | 'safe'
  | 'dock'
  // 回線渡口
  | 'raft'
  | 'water';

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
  style: 'bank' | 'floor' | 'platform' | 'wall' | 'wood' | 'water' | 'dye' | 'roof';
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
    /**
     * Depth the hinge slides back to while flipping (default −0.3): the open cloth stands up behind
     * the play plane instead of slanting through the actor standing under it (H01 §16 item 16).
     */
    openZ?: number;
    /** Where it can be flipped from. */
    triggers: Zone[];
    /** Optional pull handle drawn on a trigger (level 2: cord along the platform, valley rope). */
    handles?: Vec2[];
    /** Level 6: stays stuck until the body-line mechanism is latched (the bellows holds the layers apart). */
    needsReelLatch?: string;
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
    /** Opening line (H01 §15.4): where the player has come from. Shown at the start and after R. */
    opening?: string;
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
  /**
   * 2.5D back layer (H01 §18.13): a separate strip of floor behind the play plane, entered with W/↑
   * at `portal` and left with S/↓ from the same x. Its own solids and bounds; the cloth, eyelets,
   * mechanisms and doors exist only in front. Only optional content lives there.
   */
  backLayer?: BackLayer;
  /** Residents with optional errands (H01 §17.7, §18.11). Data only; the view draws them. */
  residents?: Resident[];
  /** No cloth bridge in this level: the cloth and eyelets are neither drawn nor usable (level 5). */
  noBridge?: boolean;
  /**
   * Where the cloth is stitched when the level opens mended (revisit). Default upper (the bridge).
   * 02, 03 and 07 use lower: the road between the doors (H01 §18.24) runs along their low floor, so a
   * player walking through, either way, never has to know to press 2 first.
   */
  mendedAnchor?: 'upper' | 'lower';
  /**
   * Return ladders (H01 §11): walking into one from its foot climbs to `top` (scripted, no collision),
   * so a fall never needs R.
   */
  ladders?: {
    x: number;
    y: number;
    reach: number;
    dir: 1 | -1;
    top: Vec2;
    keepLine?: boolean;
    /** Level 8: only there once this many body-line stages are done (residents put it up). */
    afterStage?: number;
  }[];
  /**
   * Two-way ladders (H01 §18.49): W/↑ (or F) at the foot climbs, S/↓ (or F) at the top comes down. Never by
   * walking into them, so running past one on a deck doesn't take you up.
   */
  climbs?: Climb[];
  /** The camera rises with the player on a high route: from `from` (feet y) to `to`, by `lift` in all. */
  rise?: { from: number; to: number; lift: number };
  /**
   * 身線 (H01 §10): hook the red line from the spool on a handle (F), back off onto the foot pad,
   * E/Q move the linked mechanism one tooth, F at the check latches it, X winds the line back.
   * Unlatched mechanisms return to tooth 0 when the line is wound back.
   */
  reel?: {
    handle: Spot;
    /** Where the line leaves the handle. */
    handleAt: Vec2;
    /** Foot pad (白針腳墊): E/Q only work standing on it. */
    pad: Range & { y: number };
    /**
     * Level 7: a second pad that pulls the other way. Teeth then run from −teeth (this pad) to
     * +teeth (`pad`); E on a pad pulls toward its side, Q always eases one tooth back toward 0, and
     * switching sides needs the middle first. The check latches at either end.
     */
    padBack?: Range & { y: number };
    /** Level 8 stages: the handle shows only once this toggle is done (e.g. a cloth end turned over). */
    needs?: string;
    /** Level 8 stages: what this stage moves, for the HUD badge (e.g. 左半窗). */
    label?: string;
    /**
     * Level 8 last stage: no check. With every tooth pulled the residents sew a white line along the
     * red one (sewSeconds); X after that winds the red line back and the path holds: the level is won.
     * X earlier winds it back and the sewing stops.
     */
    finale?: { sewSeconds: number; sewing: string; sewn: string; early: string };
    check: Spot;
    teeth: number;
    /** Line length from handle to waist (side-view XY, H01 §10: 3.6). */
    maxLength: number;
    toothSeconds: number;
    /**
     * Level 6: one guide post (導線柱). F next to it (line hooked) wraps the line over its slot `at`;
     * F again unwraps unless the straight line would then cross a block. `needs`: toggle that reveals it.
     */
    post?: { spot: Spot; at: Vec2; needs?: string };
    /** Areas the line may not cross (擋線區, side-view XY). E/Q are refused while it does. */
    blocks?: { minX: number; maxX: number; minY: number; maxY: number; name: string }[];
    /** Level-specific messages; level 5 keeps its built-in ferry text when omitted. */
    texts?: {
      hook: string;
      /** After each pull, indexed by the new tooth count - 1. */
      teeth: string[];
      /** After easing back, indexed by the new tooth count. */
      back: string[];
      /** reelCheck reason when the teeth aren't full yet. */
      notReady: string;
      /** E pressed with every tooth already pulled (not latched yet). */
      full: string;
      latch: string;
      /** Unlatched with no line: the mechanism falls back. */
      fallBack: string;
      /** X with the mechanism unlatched but moved / latched. */
      retractBack: string;
      retractKeep: string;
      /** F at the post (繞柱): wrapped, and unwrapped again. Generic text when omitted. */
      wrap?: string;
      unwrap?: string;
      /** Two-sided reels (padBack): after pulling to −teeth / +teeth, and after easing back to 0. */
      sides?: { back: string; front: string; middle: string; switchFirst: string };
    };
  };
  /**
   * Level 8: the body line in stages, one after another (left half-window, right half-window over the
   * post, the last red line). `reel` must be stages[0] (so `level.reel` still says "this level has a
   * body line"); the game reads the current one through `game.reelDef`. A stage is done when it is
   * latched and the line is wound back (X): it stays where it is and the next stage starts at tooth 0.
   */
  reelStages?: ReelDef[];
  /**
   * Level 8 visuals: the two half-windows behind the valley, moved by stages 0 and 1 (from → to as
   * their teeth fill), and the white line the residents sew during the last stage.
   */
  halfWindows?: {
    z: number;
    width: number;
    height: number;
    left: { x: number; fromY: number; toY: number };
    right: { x: number; fromY: number; toY: number };
    white: { from: Vec2; to: Vec2; z: number };
  };
  /**
   * Level 8 ending (H01 §11 08, option B 鏡頭翻到正面): under the quilt the upper cart and the lower
   * raft pass each other; the camera rises into the bridge and a cloth veil turns the view to the
   * front (level 1): the bridge with the new white line, a child clipping the mended window corner on
   * its rail, the yarn-ball mouse joining. Then the map stitches 08 back to 01. Skippable (render/quiltEnding.ts).
   */
  flipEnding?: {
    seconds: number;
    cart: { fromX: number; toX: number; y: number; z: number };
    raft: { fromX: number; toX: number; y: number; z: number };
    bridge: { fromX: number; toX: number; y: number; railY: number };
    actorAt: Vec2;
    child: { fromX: number; toX: number; y: number; z: number };
    yarn: { from: Vec2; to: Vec2 };
    captions: { under: string; front: string; clip: string };
  };
  /**
   * Level 7 sorting disc (分揀盤). The basket waits on the tray; F there sends it once the rack is
   * latched (bridge) and the reel is latched at an end. −teeth (padBack side) = upper outlet: the
   * basket loops back to the tray and the first loop gives `collect`. +teeth = lower outlet: the basket
   * goes through the exit door, which opens (unlocked). After that the basket can't be sent again.
   */
  sorter?: {
    tray: Spot;
    /** Visual: the disc behind the play plane, the tray's basket, the lower door the basket enters. */
    disc: { x: number; y: number; z: number };
    door: Vec2;
    loopSeconds: number;
    dropSeconds: number;
    collect: string;
    /** Who has the basket: what they say as it reaches them, and as they send it on. */
    carrier: { id: string; hello: string; bye: string };
    texts: {
      place: string;
      loopBack: string;
      loopAgain: string;
      delivered: string;
      notLatched: string;
      notSorted: string;
      busy: string;
      /** After the win, looking around without the postmark: the practice mail bag (H01 §17.5 #1). */
      practicePlace: string;
      practiceBack: string;
      practiceUp: string;
    };
  };
  /**
   * Level 5 ferry: the raft centre follows the reel teeth (xs[0] = far bank … last = near bank).
   * Latched at the near bank, the short gate opens and the basket boards; F on the raft winds it across.
   */
  ferry?: {
    xs: number[];
    width: number;
    top: number;
    thickness: number;
    rideSeconds: number;
    /** Near-bank short gate: a wall unless the raft is docked, latched and not moving. */
    gate: Solid;
    /** Recall bell on the near bank (works once the basket has boarded). */
    bell: Spot;
    /** Its twin on the far bank: calls the raft over when you come back from the next level (H01 §18.34). */
    bellFar: Spot;
    /** Basket waiting on the near bank. */
    basketAt: Vec2;
    /** Where it stands once handed over: on the receiving table (feet of the basket). */
    tableAt: { x: number; y: number; z: number };
  };
  /**
   * Level 6 dyehouse visuals: bellows on the low left platform, the glued double cloth on the right wall
   * (outer layer billows at tooth 1, inner opens at tooth 2), the baffle that hides the guide post.
   */
  dye?: { bellows: Vec2; outer: { minX: number; maxX: number; top: number; bottom: number; z: number }; baffle: Vec2; stamp: Vec2 };
  /**
   * Exploration critter (探索): it waits at spots[0]; each time the player comes within `trigger`
   * (on roughly the same height) it scurries to the next spot. At the last spot it stays, and F
   * there (within 0.45) befriends it once: recorded as found `id`, counted in the level's ✦.
   */
  critter?: {
    id: string;
    name: string;
    /** F label at the last spot, e.g. 摸摸線團鼠. */
    label: string;
    spots: Vec2[];
    trigger: number;
    /** Depth it runs at (behind or in front of the play plane). */
    z: number;
    /** Said as it flees to spots[i + 1]. */
    flee: string[];
    doneText: string;
    /**
     * 線團鼠 (H01 §15.5, the cross-level companion): befriending it winds this level's piece of thread
     * onto the yarn ball on its back. `part` 1–8 orders the pieces; `line` is that piece of the story,
     * shown in the book. The ball grows with every piece found across the levels.
     */
    yarn?: { part: number; line: string };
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
  /**
   * Level 2: a door bar (F) that needs the rack held and the low eyelet stitched. Once pulled, the ramp's
   * tension hauls the door up (Game.doorPull); `openSeconds` is the whole way.
   */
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
  /** Level 5: only operable while the reel holds this many teeth (and has settled). */
  readyAtTooth?: number;
  /** Level 5: handing the basket over here (raft docked at the far bank) wins the level. */
  handover?: boolean;
  /** Who takes it from you, and what they say as they do (the ending waits for it). */
  receiver?: { id: string; line: string };
  /** Only operable once the cloth is settled (and passable) here; 'hang' = let down from every eyelet. */
  needsAnchor?: 'upper' | 'lower' | 'hang';
  /** Exploration find (探索): counted in the level's ✦ total on the level list and win card. */
  curio?: boolean;
  /** Level 8: only operable once this many body-line stages are done. */
  needsStage?: number;
  /**
   * Only operable while this level state holds (exploration finds revealed by a mechanism):
   * 'rackUp' rack raised to the top, 'latched' rack check latched, 'flipped' cover open,
   * 'unlocked' exit opened, 'lifted' cloth stitched to an eyelet and settled (not hanging),
   * 'reelLatched' body-line reel held by its check (level 6: bellows latched open).
   */
  needsState?: 'rackUp' | 'latched' | 'flipped' | 'unlocked' | 'lifted' | 'reelLatched';
  /** Short HUD hint while not operable (e.g. 架子還壓著). */
  waitHint?: string;
  /**
   * 'ticket' visual: words on the sign's front (the model carries none), turning with it, so the back
   * keeps its picture. On the model it rides on `node` at `at` (that node's local frame), `width` wide.
   * `back`: on the back face instead, read once the sign is turned over (level 8's cloth end).
   */
  lettering?: { text: string; node: string; at: [number, number, number]; width: number; back?: boolean };
  /**
   * 'curio' visual: a small find with a glint that shows once it can be taken.
   * `appears`: the find itself is not there until it can be taken (e.g. a parcel left later).
   */
  look?: {
    shape: 'thimble' | 'box' | 'card' | 'button' | 'bead' | 'sock';
    color: string;
    z: number;
    appears?: boolean;
    /** Glint height above the spot (default 0.28): raise it where cloth or props cover the find. */
    glintY?: number;
    /** Glint depth (default look.z + 0.1): bring it in front of whatever covers the find. */
    glintZ?: number;
    /** Text drawn on the find's face (the model carries no lettering), e.g. a sign's words. */
    label?: string;
    /**
     * Where the label goes on the model (H01 §15.11 I): a child node of `curio_<id>`, the plate's
     * centre in that node's local space and its width. Without it the label sits above the find's middle.
     */
    labelOn?: { node: string; at: [number, number, number]; width: number };
  };
  /** Doing this wins the level (level 6: sending the basket down the ramp). */
  wins?: boolean;
  /** Ground added once done (e.g. a board laid over a trench). */
  adds?: Solid;
  /** Progress id recorded when done (patch board collectibles). */
  collect?: string;
  /** 1: lives in the level's back layer (H01 §18.13); reachable only from there. */
  layer?: 1;
  /** Toggle id that must be done first (an item the player carries). */
  needs?: string;
  /** Shown when F is pressed before `needs` is met. */
  missing?: string;
  doneText: string;
  /** Side content: not needed for the exit. */
  optional?: boolean;
  /** Show a HUD badge with its state. */
  badge?: boolean;
  /** A shortcut the main route doesn't need: in a level opened mended (revisit) it is already open. */
  mended?: true;
  /** How the placeholder renders it. */
  visual:
    | 'sheet'
    | 'door'
    | 'ladder'
    | 'pad'
    | 'seat'
    | 'pickup'
    | 'board'
    | 'lamp'
    | 'ticket'
    | 'basket'
    | 'rubbing'
    | 'handover'
    | 'lever'
    | 'sendBasket'
    | 'pocket'
    | 'curio';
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

/** One body-line set-up (handle, pads, check, post…): a level's `reel` or one of its `reelStages`. */
export type ReelDef = NonNullable<LevelData['reel']>;

/**
 * A resident (H01 §17.7, §18.11). Talking (F, lowest priority) moves the errand forward; nothing a
 * resident says opens a main-line lock, and an errand never takes the item away.
 */
export interface Resident {
  /** Saved errand id (progress.quests); the same id in another level is the same person. */
  id: string;
  name: string;
  /** Where they stand (feet). With `follows: 'patcher'` the level's patcher position is used. */
  at: { x: number; y: number; z: number };
  follows?: 'patcher';
  /** 1: lives in the back layer; can only be talked to there. */
  layer?: 1;
  /** The level's own scenery draws them at `at` (district.ts, finale.ts): no body is built here. */
  inScene?: boolean;
  /** Where the player stands to talk, when it isn't in front of them (level 7's carrier hangs overhead). */
  from?: { x: number; y: number };
  /** Foot of their speech bubble, when it isn't over their head. */
  bubble?: { x: number; y: number };
  /** How close (x) the player must stand on the same floor to talk. */
  reach: number;
  /** The errand: bring news of a find (an exploration item id); the item is kept. Without one they only talk. */
  quest?: { wants: string; itemName: string };
  lines: {
    /** First meeting: who they are and what they look for. */
    first: string;
    /** Errand under way, item not found yet. */
    waiting?: string;
    /** Item found after the errand was given: errand done. */
    done?: string;
    /** Item already found at the first meeting: errand done at once. */
    already?: string;
    /** Errand done (or no errand, talking again), level not finished yet. */
    thanks: string;
    /** The same once the level is finished. */
    after: string;
  };
  /** After the errand: they walk here (x) and the change in `change` shows (H01 §18.11). */
  doneMoveTo?: number;
  change?: { kind: 'flag' | 'workbench'; x: number; y: number; z: number };
}

export interface Climb {
  id: string;
  name: string;
  x: number;
  /** Feet heights at the foot and at the top (both real floors at `x`). */
  bottom: number;
  top: number;
  reach: number;
  /** Only there once this toggle is done (a ladder let down from above). */
  needs?: string;
}

/** A way between the play plane and the back layer; feet y and x are the same on both sides. */
export interface Portal {
  x: number;
  y: number;
  /** How far (x) from it W/S still work. */
  reach: number;
  /** What the front is called here (F target, step-out line). Default BackLayer.front. */
  front?: string;
  /** Shut until this toggle is done; `shut` says why. */
  needs?: string;
  shut?: string;
}

export interface BackLayer {
  name: string;
  /** Depth of the walkable strip (the actor's z while there). */
  z: number;
  solids: Solid[];
  bounds: { minX: number; maxX: number };
  /** Where you step in (front, feet y) and out (back); `reach` in x. */
  portal: Portal;
  /** More ways through, e.g. the other end of an alley (H01 §18.49). */
  portals?: Portal[];
  /** Camera zoom while there (1 = unchanged). */
  zoom: number;
  /** Greybox room: x range and height of its walls (the view draws it). */
  room: { minX: number; maxX: number; height: number };
  /**
   * What the greybox is: 'room' (level 2's workroom, default), 'lane' (level 4's boardwalk by the cart
   * track) or 'alley' (level 3's lane behind the houses,
   * open at both ends) or 'hall' (level 7's sorting hall behind the whole post office: like an alley, but
   * out of sight until you go in).
   */
  kind?: 'room' | 'lane' | 'alley' | 'hall';
  /** The guide's text while there. Default: only optional things here, go back the way you came. */
  guide?: string;
  /** What the front is called from the back (F target, step-out line). Default 工坊前面. */
  front?: string;
  /** Said when a front mechanism is tried from the back. Default BACK_BLOCKED (the workroom's). */
  blocked?: string;
  /**
   * Codex's model under public/assets/models/ replacing the greybox (node `back_room`, `back_lane` for
   * a lane, `back_alley` for an alley, `back_hall` for a hall). Default shop_back.glb for a room; the others keep their greybox until one is set (H05 §13, H01 §18.49).
   */
  model?: string;
}
