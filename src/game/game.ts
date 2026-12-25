import type { Climb, LevelData, Portal, ReelDef, RegionTag, Resident, Solid, Spot, Toggle, Vec2 } from '../level/types';
import type { QuestState } from './progress';
import { type StrayState, asleep, freshStray, onShift, strayInteractions, strayStep, strayTalk } from './stray';
import { type FestivalState, PLAYER_X, TAILOR, TAILOR_AT, feastOn, festivalInteractions, festivalRecall, festivalStep, festivalTalk, guestsHere, skipFeast } from './festival';
import { type RiverState, finaleOn, freshRiver, riverInteractions, riverStep, riverTalk, skipFinale } from './river';
import { CARRIER, HANDOUT, LETTERS, basketFull, carrierLine, delivered, heldLetters } from './letters';
import { residentStage, talkLabel, talkTo } from './residents';
import { type Anchor, type ClothShape, STIFF, clamp, heightAtX, lerp, slopeAtX, targetSag } from './cloth';
import { raftGround, raftWalls, reelAct, reelInteractions, reelLimit, reelPull, reelRetract, reelStep, toggleReady } from './reel';

export const TENSION_STEP = 0.2;
/** Seconds an event message stays before it fades. */
export const NOTICE_SECONDS = 6;
const START_TENSION = 0.2;
const STEP_UP = 0.25;
/** In the air the feet must clear a ledge (no stepping up into its side). */
const AIR_STEP = 0.02;
const GRAVITY = 11;
const JUMP_SPEED = 3.7;
const WALK_SPEED = 2.4;
const RADIUS = 0.16;
/** Actor height, for walls and ceilings. */
const HEIGHT = 0.9;
const THREAD_SPEED = 3.3;
/** Slack bridge: steeper than this the actor cannot walk up and slides back. */
const SLACK_MAX_SLOPE = 0.42;
const SLACK_WALK = 0.5;
const SLIDE_ACCEL = 13;
/** Sag behaves like a damped spring so the cloth bounces a little when tension changes. */
const SAG_STIFFNESS = 70;
const SAG_DAMPING = 9;

export interface Input {
  move: number; // -1, 0, 1
  jump: boolean;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 1 | -1;
  walk: number;
  /** 0..1, leans back while pulling the thread taut. */
  lean: number;
  /** Standing on the cloth (not on a solid). */
  onCloth: boolean;
}

export type Region = RegionTag | 'cloth' | 'air';

export interface GameState {
  anchor: Anchor;
  tension: number;
  /** Cloth end moves from origin to the anchor point while transition runs 0 → 1. */
  origin: Vec2;
  end: Vec2;
  transition: number;
  sag: number;
  sagVelocity: number;
  /** The cover hiding the low eyelet has been flipped. */
  flipped: boolean;
  /** Cover opening progress 0..1 (visual). */
  flap: number;
  /** The exit is open (gate collision removed). */
  unlocked: boolean;
  won: boolean;
  /** After winning, the player chose to stay and look around (finds, the level-8 rubbing). */
  roaming: boolean;
  visitedRight: boolean;
  /** Level 2: tool rack held by the check latch. */
  latched: boolean;
  /** Level 2: rack height 0..1 (visual, follows rackTarget()). */
  rack: number;
  /** Level 2: door bar pulled; door opening progress 0..1. */
  doorOpening: boolean;
  door: number;
  /** Level 2 side path: sample patch collected. */
  sample: boolean;
  /** Level 3 on: done state of each toggle (kept until R). */
  toggles: Record<string, boolean>;
  /** Toggle animation progress 0..1 (visual). */
  toggleAnim: Record<string, number>;
  /** Level 4: the cart has set off (once per run), its progress 0..1, then the basket lift 0..1. */
  cartStarted: boolean;
  cart: number;
  basket: number;
  delivered: boolean;
  /** 身線 (level 5 on): hooked on the handle, target tooth, animated tooth, held by the check. */
  /** wrapped: the line runs over the level's guide post (level 6). */
  reel: { hooked: boolean; teeth: number; anim: number; latched: boolean; wrapped: boolean };
  /** Level 5 ferry: raft centre, riding direction (0 still), basket whereabouts, gate opening (visual). */
  ferry: {
    raftX: number;
    riding: 0 | 1 | -1;
    target: number;
    basket: 'bank' | 'raft' | 'handed';
    gate: number;
    bellRung: number;
    /** Which bell rang last: the far bank's (true) or the near bank's. */
    bellFar: boolean;
  };
  /**
   * Level 7 sorting disc: where the basket is ('tray', looping over the upper outlet, dropping through
   * the lower one, or delivered), its route progress 0..1, loops made, and the postmark (first loop).
   * practice: after the win, while looking around without the postmark (H01 §17.5 #1), a practice
   * mail bag rides the upper loop; its route progress 0..1, or −1 when none is on the disc. It never
   * touches the delivered basket, the door or the win.
   */
  sorter: { basket: 'tray' | 'loop' | 'down' | 'delivered'; t: number; loops: number; postmark: boolean; practice: number };
  /**
   * Level 8 body-line stages: how many are done (= the index of the current one), the tooth each done
   * stage was left at (for the view), and the residents' white-line sewing 0..1 on the last stage.
   */
  stage: number;
  stageTeeth: number[];
  sew: number;
  /** Scripted climb up a return ladder (no collision while it runs). */
  /** `straight`: a two-way ladder (LevelData.climbs), up or down at one x. */
  climb: { t: number; from: Vec2; to: Vec2; straight?: boolean } | null;
  /** Exploration critter: current spot, the spot it ran from, run progress 0..1, befriended. */
  critter: { at: number; from: number; t: number; found: boolean };
  /** Failed F presses in a row on the same thing (hint escalation, H01 §07). */
  fails: number;
  failKey: string;
  /** Play time for the win card: stops at the win. */
  time: number;
  /**
   * Interface clock: keeps running after the win (looking around), so messages still fade
   * (H01 §17.5 #4). Never shown as play time.
   */
  uiTime: number;
  notice: string;
  noticeId: number;
  /** uiTime when the current notice was said. */
  noticeAt: number;
  player: Player;
  /** 沒有地址的信 (H01 §18.62): the sacks and the wrong tries of this visit. */
  stray: StrayState;
  river: RiverState;
  /** Level 4's great quilt, once it hangs there (festival.ts fills it in from the save). */
  festival: FestivalState | null;
  /** Residents who have spoken of the 縫補節 this visit. */
  recalled: string[];
  /** A resident's last line, shown over them for a while (uiTime it was said). */
  talk: { id: string; line: string; at: number; /** Called out: heard from any distance. */ far?: boolean } | null;
  /** 2.5D layer (H01 §18.13): 0 the play plane, 1 the level's back layer. */
  layer: 0 | 1;
  /** Stepping between layers: 0 → 1 over LAYER_SECONDS (no input or collision meanwhile). */
  layerMove: { t: number; to: 0 | 1 } | null;
}

/** Seconds to step between the play plane and the back layer. */
export const LAYER_SECONDS = 0.45;
/** Said when 1/2/E/Q/X are pressed in the back layer. */
export const BACK_BLOCKED = '在後面的工作間裡碰不到布橋和機關。按 S（或 ↓）回到前面。';

export type InteractionId =
  | 'cover' | 'check' | 'doorBar' | 'sample' | 'toggle' | 'hook' | 'reelCheck' | 'winder' | 'bell' | 'bellFar' | 'post' | 'critter' | 'place'
  | 'ladder' | 'entrance' | 'resident' | 'letter' | 'layer';

/**
 * What kind of thing an interaction is (H01 §18.10). The kind sets its tier: F goes to the lowest
 * tier in reach, nearest first, so a level's mechanisms are never taken over by a find or a chat.
 */
export type InteractKind = 'mechanism' | 'delivery' | 'bodyLine' | 'ladder' | 'entrance' | 'critter' | 'find' | 'resident';
export const KIND_TIER: Record<InteractKind, number> = {
  mechanism: 0,
  delivery: 0,
  bodyLine: 0,
  ladder: 1,
  entrance: 1,
  critter: 2,
  find: 2,
  resident: 3,
};

export interface Interaction {
  id: InteractionId;
  kind: InteractKind;
  /** The thing itself, shown on the selection tag, e.g. 「止回扣」. */
  name: string;
  /** Where the selection ring sits (world x, feet y of the thing; z for the back layer). */
  at: { x: number; y: number; z?: number };
  /** Verb phrase for the hint, e.g. “扣住工具架”. */
  label: string;
  ready: boolean;
  /** Why it can't be done yet (shown when F is pressed). */
  reason: string;
  distance: number;
  /** For id 'toggle': which toggle. */
  toggle?: string;
  /** Interactions from outside the simulation (doors, residents): what F does. */
  run?: () => boolean;
  /** Extra key for outside interactions with the same id (door id, resident id). */
  key?: string;
}

/** Stable identity of an interaction, for the Tab selection. */
export const interactionKey = (it: Interaction): string => it.id + ':' + (it.toggle ?? it.key ?? '');

/** How far a cover must have swung (0–1) before the low eyelet behind it shows and takes the cloth. */
export const COVER_CLEAR = 0.85;

const near = (p: Player, spot: Spot) =>
  p.grounded && !p.onCloth && Math.abs(p.y - spot.y) < 0.1 && Math.abs(p.x - spot.x) <= spot.radius;
/**
 * ✦ finds are small things picked up by hand: also from the cloth lying just over them (level 3's
 * ramp sags onto the stair that holds the dyed thread), so the height check is looser.
 */
const CURIO_REACH_Y = 0.45;
const nearCurio = (p: Player, spot: Spot) =>
  p.grounded && Math.abs(p.y - spot.y) < CURIO_REACH_Y && Math.abs(p.x - spot.x) <= spot.radius;

export class Game {
  state!: GameState;

  /**
   * Found ids already in the save (set by main.ts from loadProgress): lets a level know what an
   * earlier run collected, e.g. whether level 7 still owes the player its postmark. Never written here.
   */
  known: ReadonlySet<string> = new Set();

  /**
   * Applied after every reset, R included (set by main.ts): a revisit puts the mended world back
   * (save.ts applyRepaired). Undefined: a plain fresh start.
   */
  afterReset?: (g: Game) => void;

  constructor(readonly level: LevelData) {
    this.reset();
  }

  /** Found this run or in an earlier one. */
  hasFound(id: string): boolean {
    if (this.known.has(id)) return true;
    const s = this.state;
    const L = this.level;
    if (L.critter?.id === id && s.critter.found) return true;
    if (id === 'shop-sample' && s.sample) return true;
    if (L.sorter?.collect === id && s.sorter.postmark) return true;
    return (L.toggles ?? []).some((t) => t.collect === id && s.toggles[t.id]);
  }

  /**
   * Residents' errands (H01 §18.11): from the save (main.ts), kept across levels by resident id.
   * `onQuest` stores a change; Game itself never writes the save.
   */
  quests: Record<string, QuestState> = {};
  onQuest?: (id: string, state: QuestState) => void;
  /** This level counts as finished: in the save already (main.ts), or won this run. */
  finishedBefore = false;
  /** Every station finished in the save (H01 §18.65); this one counts once it is won, on the next visit. */
  mended: ReadonlySet<string> = new Set();
  /** E/Q pressed while a reel tooth was still moving: pulled once that tooth lands (reel.ts). */
  reelQueued = 0;
  get finished(): boolean {
    return this.finishedBefore || this.state.won;
  }

  residentStage(r: Resident) {
    return residentStage(r, this.quests[r.id], (id) => this.hasFound(id), this.finished);
  }

  /** A side story's ending is playing (H01 §18.63, §18.66): input waits, any key skips it. */
  get showing(): boolean {
    return finaleOn(this) || feastOn(this);
  }
  skipShow(): void {
    skipFinale(this);
    skipFeast(this);
  }

  /** Feet height where one talks to a resident. */
  private residentY(r: Resident): number {
    return r.id === TAILOR && guestsHere(this) ? TAILOR_AT.y : (r.from?.y ?? r.at.y);
  }

  /** Where a resident stands now (the patcher walks to the rack once latched; errands move some). */
  residentX(r: Resident): number {
    if (r.id === TAILOR && guestsHere(this)) return TAILOR_AT.x;
    if (r.from) return r.from.x;
    if (this.quests[r.id] === 'done' && r.doneMoveTo !== undefined) return r.doneMoveTo;
    const P = this.level.patcher;
    if (r.follows === 'patcher' && P) return this.patcherAfter && P.after?.moveTo !== undefined ? P.after.moveTo : P.at.x;
    return r.at.x;
  }

  /** Talk to a resident: their line over their head, and the errand moved on if it should. */
  talk(r: Resident): boolean {
    const met = !!this.quests[r.id];
    const usual = this.residentStage(r) === 'after' && !asleep(this);
    const t = talkTo(r, this.quests[r.id], (id) => this.hasFound(id), this.finished);
    if (t.quest && this.quests[r.id] !== 'done') {
      this.quests = { ...this.quests, [r.id]: t.quest };
      this.onQuest?.(r.id, t.quest);
      if (t.quest === 'done' && r.quest) this.say('委託完成，城市地圖亮起一扇窗。');
    }
    this.state.talk = { id: r.id, line: riverTalk(this, r, met) ?? festivalRecall(this, r, usual) ?? strayTalk(this, r) ?? festivalTalk(this, r) ?? carrierLine(this, r) ?? t.line, at: this.state.uiTime };
    return true;
  }

  setLetter(id: string, state: QuestState): void {
    this.quests = { ...this.quests, [id]: state };
    this.onQuest?.(id, state);
  }

  /** Letters (H01 §18.41): `key` is 'basket', or the letter shown to resident `to`. */
  private letter(key: string, to: string): boolean {
    const say = (line: string) => (this.state.talk = { id: to, line, at: this.state.uiTime });
    if (key === 'basket') {
      for (const l of LETTERS) if (l.id !== 'letter-home' && !this.quests[l.id]) this.setLetter(l.id, 'met');
      say(HANDOUT);
      this.say('兩封信順著繩子滑進取信籃。你把它們收進布袋，信封的樣子記在收集冊裡。按 M 開地圖，點站名就能直接過去。');
      return true;
    }
    const l = heldLetters(this).find((x) => x.id === key);
    if (!l) return false;
    if (l.to !== to) {
      say(l.clues[to] ?? '這封我認不出來。');
      return true;
    }
    this.setLetter(l.id, 'done');
    say(l.thanks);
    this.say(LETTERS.every((x) => delivered(this, x)) ? '三封信都送到了，城市地圖又亮起一扇窗。回倒掛郵局告訴郵差一聲吧。' : `「${l.name}」送到了，城市地圖亮起一扇窗。`);
    return true;
  }

  /** Level 7: the postmark is still missing, this run and in the save. */
  get postmarkMissing(): boolean {
    const SO = this.level.sorter;
    return !!SO && !this.state.sorter.postmark && !this.hasFound(SO.collect);
  }

  /** Level 7, after the win while looking around: the practice mail bag is offered (H01 §17.5 #1). */
  get practiceOffered(): boolean {
    const s = this.state;
    return !!this.level.sorter && s.won && s.roaming && s.sorter.basket === 'delivered' && this.postmarkMissing && !onShift(this);
  }

  reset(): void {
    const L = this.level;
    this.reelQueued = 0;
    // A new id after R too, so the opening line shows again.
    const noticeId = (this.state?.noticeId ?? -1) + 1;
    this.state = {
      anchor: 'hang',
      tension: START_TENSION,
      origin: { ...L.cloth.hangEnd },
      end: { ...L.cloth.hangEnd },
      transition: 1,
      sag: targetSag('hang', START_TENSION),
      sagVelocity: 0,
      flipped: false,
      flap: 0,
      unlocked: false,
      won: false,
      roaming: false,
      visitedRight: false,
      latched: false,
      rack: 0,
      doorOpening: false,
      door: 0,
      sample: false,
      toggles: Object.fromEntries((L.toggles ?? []).map((t) => [t.id, false])),
      toggleAnim: Object.fromEntries((L.toggles ?? []).map((t) => [t.id, 0])),
      cartStarted: false,
      cart: 0,
      basket: 0,
      delivered: false,
      reel: { hooked: false, teeth: 0, anim: 0, latched: false, wrapped: false },
      ferry: {
        raftX: L.ferry?.xs[0] ?? 0,
        riding: 0,
        target: L.ferry?.xs[0] ?? 0,
        basket: 'bank',
        gate: 0,
        bellRung: -10,
        bellFar: false,
      },
      sorter: { basket: 'tray', t: 0, loops: 0, postmark: false, practice: -1 },
      stage: 0,
      stageTeeth: [],
      sew: 0,
      climb: null,
      critter: { at: 0, from: 0, t: 1, found: false },
      fails: 0,
      failKey: '',
      time: 0,
      uiTime: 0,
      notice: L.lines?.opening ?? '',
      noticeId,
      noticeAt: 0,
      player: { x: L.spawn.x, y: L.spawn.y, vx: 0, vy: 0, grounded: true, facing: 1, walk: 0, lean: 0, onCloth: false },
      talk: null,
      stray: freshStray(),
      river: freshRiver(),
      festival: null,
      recalled: [],
      layer: 0,
      layerMove: null,
    };
    this.afterReset?.(this);
  }

  say(text: string): void {
    this.state.notice = text;
    this.state.noticeId++;
    this.state.noticeAt = this.state.uiTime;
  }

  /** The event line has been up long enough to fade (H01 §17.5 #4: about six seconds, also after the win). */
  get noticeFaded(): boolean {
    return this.state.uiTime - this.state.noticeAt > NOTICE_SECONDS;
  }

  anchorPoint(anchor: Anchor): Vec2 {
    const L = this.level;
    return anchor === 'upper' ? L.eyelets.upper : anchor === 'lower' ? L.eyelets.lower : L.cloth.hangEnd;
  }

  /**
   * Level 2, bar pulled: how far up the ramp's pull holds the back door, 0–1. The ring hauls the door as
   * the bridge hauls the rack; at the top it stays up for good (H01 §18.69).
   */
  get doorPull(): number {
    const s = this.state;
    return s.unlocked ? 1 : s.doorOpening && s.anchor === 'lower' && this.settled ? s.tension : 0;
  }

  /** The current cloth shape: shared by rendering and collision. */
  get shape(): ClothShape {
    return { root: this.level.cloth.root, end: this.state.end, sag: this.state.sag };
  }

  get settled(): boolean {
    return this.state.transition >= 1;
  }

  /**
   * Whether the cloth is a surface at all. Any stitched, settled cloth holds the player:
   * what you see is what you stand on. Only a hanging or moving cloth has no surface.
   */
  get walkable(): boolean {
    return this.state.anchor !== 'hang' && this.settled;
  }

  /** A bridge below the tension threshold: it holds you, but you slide into its dip. */
  get slack(): boolean {
    const s = this.state;
    return s.anchor === 'upper' && s.tension < STIFF - 1e-6;
  }

  /** The cloth can be crossed end to end. */
  get passable(): boolean {
    return this.walkable && !this.slack;
  }

  /**
   * The low eyelet can be used: no cover hides it, or the cover has swung far enough to show it
   * (H01 §18.28, §18.31). `flipped` is true from the key press; `flap` is how far the cloth really is.
   */
  get lowerOpen(): boolean {
    return !this.level.cover || (this.state.flipped && this.state.flap >= COVER_CLEAR);
  }

  toggle(id: string): Toggle | undefined {
    return this.level.toggles?.find((t) => t.id === id);
  }

  /** The body line in use: the level's reel, or its current stage (level 8). */
  get reelDef(): ReelDef | undefined {
    const st = this.level.reelStages;
    return st ? st[Math.min(this.state.stage, st.length - 1)] : this.level.reel;
  }

  get rackName(): string {
    return this.level.rack?.name ?? '工具架';
  }

  /** Level 4: delivery conditions still missing, as short names. */
  deliveryMissing(): string[] {
    const D = this.level.delivery;
    if (!D) return [];
    const s = this.state;
    return D.requires
      .filter((r) => (r === 'latched' ? !s.latched : r === 'flipped' ? !s.flipped : !s.toggles[r]))
      .map((r) =>
        r === 'latched'
          ? `${this.rackName}沒扣住`
          : r === 'flipped'
            ? `${this.level.cover?.name ?? '遮布'}沒翻開`
            : `${this.toggle(r)?.name ?? r}還沒好`,
      );
  }

  /** 補丁匠 has moved on to their second line (rack latched / level won). */
  get patcherAfter(): boolean {
    const a = this.level.patcher?.after;
    if (!a) return false;
    return a.when === 'latched' ? this.state.latched : this.state.won;
  }

  /** Required toggles not done yet (exit.requires). */
  missing(): Toggle[] {
    const req = this.level.exit.requires ?? [];
    return req.filter((id) => !this.state.toggles[id]).map((id) => this.toggle(id)!);
  }

  clothHeight(x: number): number | null {
    return this.walkable ? heightAtX(this.shape, x) : null;
  }

  /** Level 2: the bridge is taut on the upper eyelet, so the pulley holds the rack at the top. */
  get rackAtTop(): boolean {
    return this.state.anchor === 'upper' && this.settled && this.state.tension >= STIFF - 1e-6;
  }

  /** Level 2: where the rack should be (0 down … 1 up). Latched racks stay up. */
  rackTarget(): number {
    const s = this.state;
    if (!this.level.rack) return 0;
    if (s.latched) return 1;
    if (s.anchor !== 'upper' || !this.settled) return 0;
    return Math.min(1, s.tension / STIFF);
  }

  /** Won and not looking around: input does nothing (the win card is up). */
  get frozen(): boolean {
    return this.state.won && !this.state.roaming;
  }

  /** In (or stepping to) the back layer: the bridge and mechanisms are out of reach; says so. */
  private awayFromPlane(): boolean {
    if (!this.state.layer && !this.state.layerMove) return false;
    this.say(this.level.backLayer?.blocked ?? BACK_BLOCKED);
    return true;
  }

  /** The way through to (or out of) the back layer under the player's feet, if any. */
  get portalHere(): Portal | undefined {
    const B = this.level.backLayer;
    const p = this.state.player;
    if (!B || !p.grounded || p.onCloth) return undefined;
    return [B.portal, ...(B.portals ?? [])].find((o) => Math.abs(p.y - o.y) < 0.05 && Math.abs(p.x - o.x) <= o.reach);
  }

  get atPortal(): boolean {
    return !!this.portalHere;
  }

  /** Why stepping between layers is not possible now, or ''. */
  layerBlocked(): string {
    const s = this.state;
    if (this.frozen) return '完成卡還開著';
    if (s.layerMove || s.climb) return '正在移動';
    if (!s.player.grounded) return '先站穩';
    if (s.reel.hooked) return '身線還掛著，先按 X 收回';
    const o = this.portalHere;
    if (o?.needs && !s.toggles[o.needs]) return o.shut ?? '這扇門關著';
    return '';
  }

  /**
   * W/↑ (dir 1) steps into the back layer, S/↓ (dir −1) back out, only at the portal. Returns whether
   * a step started. Elsewhere it does nothing (so W/S never surprise anyone away from the curtain).
   */
  stepLayer(dir: 1 | -1): boolean {
    const s = this.state;
    const B = this.level.backLayer;
    const o = this.portalHere;
    if (!B || !o) return false;
    if ((dir === 1) !== (s.layer === 0)) return false;
    const why = this.layerBlocked();
    if (why) {
      this.say(why);
      return false;
    }
    s.layerMove = { t: 0, to: dir === 1 ? 1 : 0 };
    const p = s.player;
    p.vx = 0;
    p.x = o.x;
    this.say(dir === 1 ? `走進${B.name}。按 S（或 ↓）回到前面。` : `回到${o.front ?? B.front ?? '工坊前面'}。`);
    return true;
  }

  /** The two-way ladder that goes `dir` (1 up, −1 down) from where the player stands, if any. */
  climbHere(dir: 1 | -1): Climb | undefined {
    const s = this.state;
    const p = s.player;
    if (s.layer || !p.grounded || p.onCloth) return undefined;
    return this.level.climbs?.find(
      (c) => (!c.needs || s.toggles[c.needs]) && Math.abs(p.y - (dir === 1 ? c.bottom : c.top)) < 0.05 && Math.abs(p.x - c.x) <= c.reach,
    );
  }

  private stepClimb(dir: 1 | -1): boolean {
    const c = this.climbHere(dir);
    const s = this.state;
    if (!c || this.frozen || s.climb || s.layerMove || s.reel.hooked) return false;
    s.climb = { t: 0, from: { x: s.player.x, y: s.player.y }, to: { x: c.x, y: dir === 1 ? c.top : c.bottom }, straight: true };
    s.player.grounded = false;
    return true;
  }

  /** W/↑ (1) or S/↓ (−1): a ladder here, else the way into or out of the back layer. */
  upDown(dir: 1 | -1): boolean {
    return this.stepClimb(dir) || this.stepLayer(dir);
  }

  /** Floor bounds of the current layer. */
  get bounds(): { minX: number; maxX: number } {
    const B = this.level.backLayer;
    return B && this.state.layer ? B.bounds : this.level.bounds;
  }

  /**
   * Win card 「留下來逛逛」: keep playing the finished level (finds, the level-8 rubbing). The level
   * stays won and recorded; R starts it over.
   */
  roam(): void {
    if (!this.state.won) return;
    this.state.roaming = true;
    this.say('已經完成了。四處看看吧，還沒找到的東西都還在。按 R 重新開始，按 M 打開地圖。');
  }

  // ---------- actions ----------

  thread(anchor: 'upper' | 'lower'): boolean {
    const s = this.state;
    if (this.frozen) return false;
    if (this.awayFromPlane()) return false;
    if (this.level.noBridge) {
      this.say('這裡沒有可以接布的扣眼。用身線拉動渡筏：到岸邊的木梭拉柄旁按 F。');
      return false;
    }
    if (anchor === 'lower' && !this.lowerOpen) {
      const name = this.level.cover?.name ?? '遮布';
      this.say(s.flipped ? `${name}還在翻開，等低扣眼露出來再接。` : `還找不到低扣眼。先翻開${name}看看。`);
      return false;
    }
    if (s.anchor === anchor) {
      this.say(anchor === 'upper' ? '布已經接在上扣眼。' : '布已經接在低扣眼。');
      return false;
    }
    const switching = s.anchor !== 'hang';
    // The bridge and the body line are independent (H01 §10); only E/Q/X go to the line while hooked.
    s.origin = { ...s.end };
    s.transition = 0;
    s.anchor = anchor;
    if (anchor === 'upper') {
      this.say(
        (switching ? '拆下低處的線，' : '') +
          (s.tension >= STIFF
            ? '線穿過上扣眼，布面直接繃緊成橋。'
            : s.reel.hooked
              ? '線穿過右岸上扣眼。身線還掛著，E 會拉身線；先按 X 收回身線，再按 E 收緊布橋。'
              : '線穿過右岸上扣眼。按 E 收線，把布拉緊。'),
      );
    } else {
      this.say(
        this.level.lines?.threadLower
          ? (switching ? '拆下高處的線，' : '') + this.level.lines.threadLower
          : (switching ? '拆下右岸的線，' : '') + '布改接到低扣眼，從左岸斜斜搭成一道坡。',
      );
    }
    return true;
  }

  cut(): boolean {
    const s = this.state;
    if (!this.frozen && this.awayFromPlane()) return false;
    // X winds the body line back first; the bridge stays (H01 §10).
    if (s.reel.hooked && !this.frozen) return reelRetract(this);
    if (this.level.noBridge) {
      this.say('身線沒有掛在拉柄上。');
      return false;
    }
    if (s.anchor === 'hang' || this.frozen) {
      this.say('布沒有接在任何扣眼上。');
      return false;
    }
    s.origin = { ...s.end };
    s.transition = 0;
    s.anchor = 'hang';
    const home = this.level.toggles ? '固定端' : '左岸';
    this.say(
      this.level.rack && !s.latched
        ? `接線拆開了，布垂回${home}。沒扣住的${this.rackName}跟著降了下去。`
        : `接線拆開了，布垂回${home}。`,
    );
    return true;
  }

  adjustTension(delta: number): boolean {
    const s = this.state;
    if (this.frozen) return false;
    if (this.awayFromPlane()) return false;
    // With the body line hooked, E/Q pull or ease the linked mechanism instead of the bridge.
    if (s.reel.hooked) return reelPull(this, delta);
    if (this.level.noBridge) {
      this.say('先到木梭拉柄旁按 F，掛上身線。');
      return false;
    }
    if (s.anchor === 'hang') {
      this.say('先把布穿到扣眼上，才能收放線。');
      return false;
    }
    const before = s.tension;
    s.tension = clamp(Math.round((s.tension + delta) * 100) / 100, 0, 1);
    if (s.tension === before) return false;
    if (delta > 0) s.player.lean = 1;
    const rack = this.level.rack && !s.latched && s.anchor === 'upper';
    if (s.anchor === 'upper') {
      if (before < STIFF && s.tension >= STIFF)
        this.say(rack ? `啪一聲，布面繃緊了，滑輪把${this.rackName}拉到頂。` : '啪一聲，布面繃緊了，可以走過去。');
      else if (before >= STIFF && s.tension < STIFF)
        this.say('線放太鬆，布面垂成深凹，滑到中間就走不出去了。');
      else if (rack)
        this.say(delta > 0 ? `收線，橋面和${this.rackName}一起抬高。` : `放線，橋面和${this.rackName}一起降下。`);
      else this.say(delta > 0 ? '收線，布面抬高了一點。' : '放線，布面又垂下一些。');
    } else {
      if (s.doorOpening && !s.unlocked)
        this.say(delta < 0 ? '放線，後門跟著往下垂。' : s.tension < 1 ? '收線，拉環把後門又往上捲了一段。' : '坡道繃得筆直，後門一路捲到頂。');
      else this.say(delta > 0 ? '收線，坡道變得更平直。' : '放線，坡道往下凹。');
    }
    return true;
  }

  canFlip(): boolean {
    const s = this.state;
    const p = s.player;
    const cover = this.level.cover;
    if (!cover || s.flipped || !p.grounded || p.onCloth) return false;
    return cover.triggers.some(
      (z) => Math.abs(p.y - z.y) < 0.3 && p.x >= z.minX && p.x <= z.maxX,
    );
  }

  flip(): boolean {
    const s = this.state;
    if (!this.level.cover) {
      this.say('附近沒有可以用 F 操作的東西。');
      return false;
    }
    const name = this.level.cover.name;
    if (s.flipped) {
      this.say(`${name}已經翻開了。`);
      return false;
    }
    if (!this.canFlip()) {
      this.say(`離${name}太遠。`);
      return false;
    }
    s.flipped = true;
    this.say(`${name}翻上來了。背面藏著一個青色的低扣眼。`);
    return true;
  }

  /** Everything F could act on from where the player stands, nearest first. */
  interactions(): Interaction[] {
    if (this.showing) return [];
    const s = this.state;
    const L = this.level;
    const p = s.player;
    const out: Interaction[] = [];
    for (const l of L.ladders ?? []) {
      // Return ladders start by walking into them; F (or the tag) climbs too.
      if (l.afterStage !== undefined && s.stage < l.afterStage) continue;
      if (!p.grounded || Math.abs(p.y - l.y) > 0.05 || Math.abs(p.x - l.x) > l.reach) continue;
      if (Math.sign(p.x - l.x) === l.dir) continue;
      out.push({
        id: 'ladder', kind: 'ladder', name: '回程梯', at: { x: l.x, y: l.y }, key: `${l.x},${l.y}`,
        label: `爬上去（或往${l.dir === 1 ? '右' : '左'}走）`, ready: true, reason: '', distance: Math.abs(p.x - l.x),
      });
    }
    for (const dir of [1, -1] as const) {
      const c = this.climbHere(dir);
      if (c)
        out.push({
          id: 'ladder', kind: 'ladder', name: c.name, at: { x: c.x, y: p.y }, key: `${c.id},${dir}`,
          label: dir === 1 ? '爬上去（W／↑）' : '爬下去（S／↓）', ready: true, reason: '', distance: Math.abs(p.x - c.x),
        });
    }
    for (const extra of this.extraInteractions) out.push(...extra());
    for (const r of L.residents ?? []) {
      if ((r.layer ?? 0) !== s.layer) continue;
      const x = this.residentX(r);
      const y = this.residentY(r);
      if (!p.grounded || Math.abs(p.y - y) > 0.15 || Math.abs(p.x - x) > r.reach) continue;
      out.push({
        id: 'resident', kind: 'resident', key: r.id, name: r.name, at: { x, y },
        label: r.id === CARRIER && asleep(this) ? '輕輕叫他' : talkLabel(r, this.residentStage(r)), ready: true, reason: '', distance: Math.abs(p.x - x),
      });
      // Letters come after the talk, so handing one over is always a choice (Tab); the carrier only hands out.
      const letter = (key: string, name: string, label: string): Interaction => ({
        id: 'letter', kind: 'resident', key, name, at: { x, y }, label, ready: true, reason: '',
        distance: Math.abs(p.x - x), run: () => this.letter(key, r.id),
      });
      if (r.id === CARRIER) {
        if (basketFull(this)) out.splice(-1, 0, letter('basket', '取信籃', '領信'));
      } else for (const l of heldLetters(this)) out.push(letter(l.id, l.name, `交給${r.name}`));
    }
    if (L.cover && this.canFlip()) {
      const z = L.cover.triggers.find((t) => Math.abs(p.y - t.y) < 0.3 && p.x >= t.minX && p.x <= t.maxX)!;
      const stuck = !!L.cover.needsReelLatch && !s.reel.latched;
      out.push({
        id: 'cover',
        kind: 'mechanism',
        name: L.cover.name,
        at: { x: (z.minX + z.maxX) / 2, y: z.y },
        label: `翻開${L.cover.name}`,
        ready: !stuck,
        reason: stuck ? L.cover.needsReelLatch! : '',
        distance: Math.abs(p.x - (z.minX + z.maxX) / 2),
      });
    }
    if (L.rack && !s.latched && near(p, L.rack.check)) {
      out.push({
        id: 'check',
        kind: 'mechanism',
        name: `${this.rackName}止回扣`,
        at: { x: L.rack.check.x, y: L.rack.check.y },
        label: `扣住${this.rackName}`,
        ready: this.rackAtTop,
        reason: `${this.rackName}還沒抬到頂，止回扣卡不上。把上扣眼的橋收緊到 60% 以上。`,
        distance: Math.abs(p.x - L.rack.check.x),
      });
    }
    if (L.doorBar && !s.doorOpening && near(p, L.doorBar)) {
      const ready = s.latched && s.anchor === 'lower' && this.settled;
      out.push({
        id: 'doorBar',
        kind: 'mechanism',
        name: '門栓',
        at: { x: L.doorBar.x, y: L.doorBar.y },
        label: '拉開門栓',
        ready,
        reason: !s.latched
          ? '橫閂另一頭連著工具架的卡榫。工具架沒扣住，門栓搬不動。'
          : '拉環還鬆著。把布接到低扣眼，拉環才會被拖緊。',
        distance: Math.abs(p.x - L.doorBar.x),
      });
    }
    const S = L.sample;
    if (
      S &&
      !s.sample &&
      p.grounded &&
      p.onCloth &&
      this.slack &&
      p.x >= S.minX &&
      p.x <= S.maxX &&
      p.y >= S.minY &&
      p.y <= S.maxY
    ) {
      out.push({
        id: 'sample', kind: 'mechanism', name: '補丁樣片', at: { x: S.at.x, y: S.minY },
        label: '取下樣片', ready: true, reason: '', distance: Math.abs(p.x - S.at.x),
      });
    }
    const C = L.critter;
    if (C && !s.critter.found && s.critter.t >= 1 && s.critter.at === C.spots.length - 1) {
      const c = C.spots[s.critter.at];
      if (near(p, { ...c, radius: 0.45 }))
        out.push({
          id: 'critter', kind: 'critter', name: '線團鼠', at: { x: c.x, y: c.y },
          label: C.label, ready: true, reason: '', distance: Math.abs(p.x - c.x),
        });
    }
    out.push(...reelInteractions(this), ...strayInteractions(this), ...riverInteractions(this), ...festivalInteractions(this));
    const SO = L.sorter;
    if (SO && this.practiceOffered && near(p, SO.tray)) {
      // Practice mail bag: only the upper loop, so it can never be delivered a second time.
      const busy = s.sorter.practice >= 0;
      const up = s.reel.latched && s.reel.teeth < 0;
      out.push({
        id: 'place',
        kind: 'delivery',
        name: '接籃架',
        at: { x: SO.tray.x, y: SO.tray.y },
        label: '把練習郵包放上接籃架',
        ready: !busy && s.latched && up,
        reason: busy ? SO.texts.busy : !s.latched ? SO.texts.notLatched : SO.texts.practiceUp,
        distance: Math.abs(p.x - SO.tray.x),
      });
    } else if (SO && s.sorter.basket !== 'delivered' && near(p, SO.tray)) {
      const sorted = s.reel.latched && Math.abs(s.reel.teeth) >= (L.reel?.teeth ?? 1);
      out.push({
        id: 'place',
        kind: 'delivery',
        name: '接籃架',
        at: { x: SO.tray.x, y: SO.tray.y },
        label: '把布籃放上接籃架',
        ready: s.sorter.basket === 'tray' && s.latched && sorted,
        reason: s.sorter.basket !== 'tray' ? SO.texts.busy : !s.latched ? SO.texts.notLatched : SO.texts.notSorted,
        distance: Math.abs(p.x - SO.tray.x),
      });
    }
    for (const t of L.toggles ?? []) {
      if (s.toggles[t.id] || !(t.curio ? nearCurio(p, t.spot) : near(p, t.spot))) continue;
      const receive = L.delivery?.receive === t.id;
      const ready = (!t.needs || s.toggles[t.needs]) && (!receive || s.delivered) && toggleReady(this, t);
      out.push({
        id: 'toggle',
        kind: t.curio ? 'find' : receive ? 'delivery' : 'mechanism',
        name: t.name,
        at: { x: t.spot.x, y: t.spot.y },
        toggle: t.id,
        label: t.label,
        ready,
        reason: receive && !s.delivered ? this.deliveryReason() : (t.missing ?? ''),
        // A ✦ find that can't be taken yet never takes F from a mechanism in reach.
        distance: Math.abs(p.x - t.spot.x) + (t.curio && !ready ? 1 : 0),
      });
    }
    // The back layer (H01 §18.13) keeps its own things: only its finds and its way out there, and
    // none of them from the front.
    const BL = L.backLayer;
    if (s.layerMove) return [];
    const portal = this.portalHere;
    if (BL && portal) {
      const inBack = s.layer === 1;
      const why = this.layerBlocked();
      out.push({
        id: 'layer', kind: 'entrance', key: inBack ? 'out' : 'in',
        name: inBack ? (portal.front ?? BL.front ?? '工坊前面') : BL.name, at: { x: portal.x, y: portal.y },
        label: inBack ? '回到前面（S／↓）' : '走進去（W／↑）', ready: !why, reason: why,
        distance: Math.abs(p.x - portal.x),
      });
    }
    const here = (it: Interaction) => {
      if (!BL) return true;
      // Residents were picked by layer above; their letters and lines go with them.
      const own = it.id === 'layer' || it.id === 'resident' || it.id === 'letter';
      const layer = own ? s.layer : it.toggle ? (this.toggle(it.toggle)?.layer ?? 0) : 0;
      if (layer) it.at = { ...it.at, z: BL.z };
      return layer === s.layer;
    };
    // W/S already work a doorway, so F takes a find lying in it first (one that can't be taken yet waits).
    const rank = (it: Interaction) =>
      it.id === 'layer' ? { tier: KIND_TIER.find, d: it.distance + 0.5 } : { tier: KIND_TIER[it.kind], d: it.distance };
    return out.filter(here).sort((a, b) => rank(a).tier - rank(b).tier || rank(a).d - rank(b).d);
  }

  /**
   * Interactions supplied from outside the simulation (main.ts doors, residents): each returns what
   * is in reach now, with `run` for F. Not saved; set again on every page load.
   */
  extraInteractions: (() => Interaction[])[] = [];
  /** The Tab selection (interactionKey), kept only while that thing stays in reach. */
  private focusKey = '';

  /** What F acts on: the Tab selection if still in reach, else the first by tier and distance. */
  get focus(): Interaction | undefined {
    const all = this.interactions();
    return all.find((i) => interactionKey(i) === this.focusKey) ?? all[0];
  }

  /** Tab: select the next thing in reach (wraps). Returns it, or undefined when nothing is. */
  cycleFocus(): Interaction | undefined {
    const all = this.interactions();
    if (!all.length) return undefined;
    // Nothing selected yet means the first is: Tab moves on to the second.
    const at = Math.max(0, all.findIndex((i) => interactionKey(i) === this.focusKey));
    const next = all[(at + 1) % all.length];
    this.focusKey = interactionKey(next);
    return next;
  }

  /** Select one thing (a click on it). */
  setFocus(it: Interaction | undefined): void {
    this.focusKey = it ? interactionKey(it) : '';
  }

  /** F: act on the nearest thing in reach, or explain what is missing. */
  interact(): boolean {
    const s = this.state;
    if (this.frozen) return false;
    const it = this.focus;
    if (!it) {
      if (this.level.rack || this.level.doorBar || this.level.toggles || !this.level.cover)
        this.say('附近沒有可以用 F 操作的東西。');
      else return this.flip(); // level 1: F only flips the flap, keep its message
      return false;
    }
    if (!it.ready) {
      const key = it.id + (it.toggle ?? '');
      s.fails = s.failKey === key ? s.fails + 1 : 1;
      s.failKey = key;
      this.say(it.reason);
      return false;
    }
    s.fails = 0;
    s.failKey = '';
    if (it.run) return it.run();
    switch (it.id) {
      case 'ladder':
        return this.stepClimb(1) || this.stepClimb(-1) || this.climbLadder();
      case 'layer':
        return this.stepLayer(this.state.layer ? -1 : 1);
      case 'resident': {
        const r = this.level.residents?.find((x) => x.id === it.key);
        return r ? this.talk(r) : false;
      }
      case 'cover':
        return this.flip();
      case 'check':
        s.latched = true;
        this.say(`喀！止回扣咬住了。${this.rackName}已扣住，就算拆線也會留在高處。`);
        return true;
      case 'doorBar':
        s.doorOpening = true;
        this.say(
          s.tension >= 1
            ? '門栓搬開了。坡道繃得筆直，拉環一口氣把後門捲到頂。'
            : '門栓搬開了。後門連著坡道的拉環：坡道收得多緊，門就捲得多高。按 E 再收緊。',
        );
        return true;
      case 'sample':
        s.sample = true;
        this.say('取下補丁樣片，收進工具袋。按 E 收線就能離開。');
        return true;
      case 'toggle':
        return this.doToggle(it.toggle!);
      case 'critter':
        s.critter.found = true;
        this.say(this.level.critter!.doneText);
        return true;
      case 'place':
        if (s.sorter.basket === 'delivered') {
          s.sorter.practice = 0;
          this.say(this.level.sorter!.texts.practicePlace);
          return true;
        }
        s.sorter.basket = s.reel.teeth < 0 ? 'loop' : 'down';
        s.sorter.t = 0;
        this.say(this.level.sorter!.texts.place);
        return true;
      default:
        return reelAct(this, it);
    }
  }

  /**
   * Start up a return ladder whose foot the player stands at: walking into it (`move` = its
   * direction) or F on it (no `move`). Returns whether a climb started.
   */
  climbLadder(move?: number): boolean {
    const s = this.state;
    const p = s.player;
    if (s.layer) return false;
    for (const l of this.level.ladders ?? []) {
      if (l.afterStage !== undefined && s.stage < l.afterStage) continue;
      if (!p.grounded || (move !== undefined && move !== l.dir) || Math.abs(p.y - l.y) > 0.05) continue;
      if (Math.abs(p.x - l.x) > l.reach || Math.sign(p.x - l.x) === l.dir) continue;
      if (s.reel.hooked && !l.keepLine) reelRetract(this, '爬梯前先把線收回腰側。');
      s.climb = { t: 0, from: { x: p.x, y: p.y }, to: { ...l.top } };
      p.grounded = false;
      return true;
    }
    return false;
  }

  /** Why the basket can't be received yet. */
  deliveryReason(): string {
    const s = this.state;
    if (s.cartStarted) return '布籃還在路上，等它升到收件台。';
    const miss = this.deliveryMissing();
    return `收件台還是空的。小車停在左站：${miss.join('、')}。`;
  }

  /** Level 7: the basket rides the sorting disc's route; the upper loop returns it, the lower opens the door. */
  private sorterStep(dt: number): void {
    const SO = this.level.sorter;
    const so = this.state.sorter;
    strayStep(this, dt);
    if (SO && so.practice >= 0) {
      so.practice = Math.min(1, so.practice + dt / SO.loopSeconds);
      if (so.practice >= 1) {
        so.practice = -1;
        const first = !so.postmark;
        so.postmark = true;
        this.say(first ? SO.texts.practiceBack : SO.texts.loopAgain);
      }
    }
    if (!SO || (so.basket !== 'loop' && so.basket !== 'down')) return;
    so.t = Math.min(1, so.t + dt / (so.basket === 'loop' ? SO.loopSeconds : SO.dropSeconds));
    if (so.t < 1) return;
    so.t = 0;
    if (so.basket === 'loop') {
      so.basket = 'tray';
      so.loops++;
      // A wrong route twice never gives a second postmark.
      if (!so.postmark) {
        so.postmark = true;
        this.say(SO.texts.loopBack);
      } else this.say(SO.texts.loopAgain);
    } else {
      so.basket = 'delivered';
      this.state.unlocked = true;
      this.say(SO.texts.delivered);
      this.callOut(SO.carrier.id, SO.carrier.bye);
    }
  }

  /** The critter scurries one spot ahead whenever the player gets close (until its last spot). */
  private critterStep(dt: number): void {
    const C = this.level.critter;
    if (!C) return;
    const c = this.state.critter;
    const p = this.state.player;
    if (c.t < 1) {
      c.t = Math.min(1, c.t + dt / 0.7);
      return;
    }
    if (c.at >= C.spots.length - 1) return;
    // The 線團鼠 lives in the play plane: walking past it in the back layer doesn't startle it.
    if (this.state.layer) return;
    const at = C.spots[c.at];
    if (Math.abs(p.x - at.x) < C.trigger && Math.abs(p.y - at.y) < 0.6) {
      c.from = c.at;
      c.at++;
      c.t = 0;
      if (C.flee[c.from]) this.say(C.flee[c.from]);
    }
  }

  /** A resident says something of their own accord, heard from anywhere in the level. */
  callOut(id: string, line: string, after = 0): void {
    this.state.talk = { id, line, at: this.state.uiTime + after, far: true };
  }

  private doToggle(id: string): boolean {
    const s = this.state;
    const t = this.toggle(id)!;
    s.toggles[id] = true;
    const req = this.level.exit.requires;
    const opens = !!req && !s.unlocked && req.includes(id) && this.missing().length === 0;
    if (opens) s.unlocked = true;
    const left = this.missing();
    let text = t.doneText;
    const D = this.level.delivery;
    if (t.wins) {
      if (t.receiver) this.callOut(t.receiver.id, t.receiver.line);
      s.won = true;
      s.player.vx = 0;
      this.say(this.level.lines?.winLine ?? t.doneText);
      return true;
    }
    if (t.handover) {
      s.ferry.basket = 'handed';
      if (t.receiver) this.callOut(t.receiver.id, t.receiver.line);
      s.won = true;
      s.player.vx = 0;
      this.say(this.level.lines?.winLine ?? t.doneText);
      return true;
    }
    if (D?.receive === id) {
      s.won = true;
      s.player.vx = 0;
      this.say(t.doneText);
      return true;
    }
    if (D && D.requires.includes(id) && !s.cartStarted) {
      const miss = this.deliveryMissing();
      if (miss.length) text += `小車還停在站上：${miss.join('、')}。`;
    }
    if (opens) text += '送布口的路通了，往右走出巷子。';
    else if (req?.includes(id) && left.length) text += `還差：${left.map((m) => m.name).join('、')}。`;
    this.say(text);
    return true;
  }

  // ---------- queries ----------

  /** Solids that currently collide: the level's blocks plus the exit gate while it is shut. */
  solids(): Solid[] {
    const s = this.state;
    const L = this.level;
    const out = this.ground();
    if (s.layer && L.backLayer) return out;
    for (const t of L.toggles ?? []) if (t.gate && !s.toggles[t.id]) out.push(t.gate);
    if (L.exit.gate && !s.unlocked) out.push(L.exit.gate);
    out.push(...raftWalls(this));
    return out;
  }

  /** Walkable solids: the level's blocks plus ground added by done toggles (gates excluded). */
  ground(): Solid[] {
    const s = this.state;
    if (s.layer && this.level.backLayer) return [...this.level.backLayer.solids];
    const adds = (this.level.toggles ?? []).filter((t) => t.adds && s.toggles[t.id]).map((t) => t.adds!);
    return [...this.level.solids, ...adds, ...raftGround(this)];
  }

  /** The solid whose top the player stands on, if any. */
  private standingOn(): Solid | undefined {
    const p = this.state.player;
    if (!p.grounded || p.onCloth) return undefined;
    return this.ground().find((b) => p.x >= b.minX && p.x <= b.maxX && Math.abs(b.top - p.y) < 1e-6);
  }

  region(): Region {
    const p = this.state.player;
    if (!p.grounded) return 'air';
    if (p.onCloth) return 'cloth';
    return this.standingOn()?.region ?? 'air';
  }

  /** Tops of solid ground at X (not gates), highest first. */
  private groundTops(x: number): number[] {
    return this.ground().filter((b) => x >= b.minX && x <= b.maxX).map((b) => b.top);
  }

  /** Walkable heights at X, highest first. */
  surfacesAt(x: number): number[] {
    const out = this.groundTops(x);
    // The cloth is only in the play plane.
    const c = this.state.layer ? null : this.clothHeight(x);
    if (c !== null) out.push(c);
    return out.sort((a, b) => b - a);
  }

  private isCloth(h: number, x: number): boolean {
    if (this.state.layer) return false;
    return h === this.clothHeight(x) && !this.groundTops(x).includes(h);
  }

  // ---------- simulation ----------

  update(dt: number, input: Input): void {
    const s = this.state;
    const L = this.level;
    const p = s.player;
    s.time += s.won ? 0 : dt;
    s.uiTime += dt;

    // Cloth end travels to its anchor; sag springs toward the tension target.
    s.transition = Math.min(1, s.transition + dt * THREAD_SPEED);
    const t = 1 - (1 - s.transition) ** 3;
    const goal = this.anchorPoint(s.anchor);
    s.end = { x: lerp(s.origin.x, goal.x, t), y: lerp(s.origin.y, goal.y, t) };
    const sagGoal = targetSag(s.anchor, s.tension);
    s.sagVelocity += ((sagGoal - s.sag) * SAG_STIFFNESS - s.sagVelocity * SAG_DAMPING) * dt;
    s.sag = Math.max(0, s.sag + s.sagVelocity * dt);
    s.flap = lerp(s.flap, s.flipped ? 1 : 0, Math.min(1, dt * 6));
    s.rack = lerp(s.rack, this.rackTarget(), Math.min(1, dt * 5));
    p.lean = Math.max(0, p.lean - dt * 1.6);
    for (const id in s.toggleAnim)
      s.toggleAnim[id] = lerp(s.toggleAnim[id], s.toggles[id] ? 1 : 0, Math.min(1, dt * 4));

    // Back door: once the bar is pulled it follows the ramp's pull; the gate only stops colliding at the top.
    if (s.doorOpening && !s.unlocked && L.doorBar) {
      const step = dt / L.doorBar.openSeconds;
      s.door = clamp(this.doorPull, s.door - step, s.door + step);
      if (s.door >= 1) {
        s.unlocked = true;
        this.say('後門捲到頂，扣住了。往右走出工坊。');
      }
    }

    // Level 4: the cart sets off once every condition holds, then the basket rises.
    const D = L.delivery;
    if (D && !s.won) {
      if (!s.cartStarted && this.deliveryMissing().length === 0) {
        s.cartStarted = true;
        this.say('條件都齊了。小車沿著接好的軌道出發。');
      }
      if (s.cartStarted && !s.delivered) {
        if (s.cart < 1) s.cart = Math.min(1, s.cart + dt / D.cartSeconds);
        else s.basket = Math.min(1, s.basket + dt / D.liftSeconds);
        if (s.basket >= 1) {
          s.delivered = true;
          this.say('布籃升到收件台了。到布籃旁按 F 領收。');
        }
      }
    }

    // Return ladder: a scripted climb, then back to normal footing on the bank.
    if (s.climb) {
      const c = s.climb;
      c.t = Math.min(1, c.t + dt / 1.1);
      const up = c.straight ? c.t : Math.min(1, c.t / 0.7);
      const over = c.straight ? Math.min(1, c.t / 0.2) : Math.max(0, (c.t - 0.7) / 0.3);
      p.x = lerp(c.from.x, c.to.x, over);
      p.y = lerp(c.from.y, c.to.y, up);
      p.vx = p.vy = 0;
      p.walk += dt * 6;
      if (c.t >= 1) {
        s.climb = null;
        p.grounded = true;
        p.onCloth = false;
      }
      return;
    }

    // Stepping between layers (H01 §18.13): scripted, no input or collision; then normal footing.
    if (s.layerMove) {
      const m = s.layerMove;
      m.t = Math.min(1, m.t + dt / LAYER_SECONDS);
      p.vx = p.vy = 0;
      p.walk += dt * 6;
      if (m.t >= 1) {
        s.layer = m.to;
        s.layerMove = null;
        p.grounded = true;
        p.onCloth = false;
      }
      return;
    }

    // Level 5: teeth and raft move first, carrying whoever stands on the raft.
    reelStep(this, dt);
    riverStep(this, dt);
    festivalStep(this, dt);
    this.sorterStep(dt);

    // Horizontal motion.
    const still = this.frozen || this.showing;
    const gap = PLAYER_X - p.x;
    const move = feastOn(this) ? (Math.abs(gap) > 0.08 ? Math.sign(gap) : 0) : still ? 0 : Math.sign(input.move);
    if (move) p.facing = move > 0 ? 1 : -1;
    if (p.onCloth && p.grounded && this.slack) {
      // Slack cloth: weak footing, slide toward the dip, can't climb the steep sides.
      const slope = slopeAtX(this.shape, p.x);
      const uphill = move !== 0 && Math.sign(move) === Math.sign(slope);
      const want = uphill && Math.abs(slope) > SLACK_MAX_SLOPE ? 0 : move * WALK_SPEED * SLACK_WALK;
      p.vx = lerp(p.vx, want, Math.min(1, dt * 15));
      p.vx -= slope * SLIDE_ACCEL * dt;
    } else {
      p.vx = lerp(p.vx, move * WALK_SPEED, Math.min(1, dt * 15));
    }
    if (input.jump && p.grounded && !still) {
      p.vy = JUMP_SPEED;
      p.grounded = false;
    }

    const oldX = p.x;
    const oldY = p.y;
    const B = this.bounds;
    p.x = clamp(p.x + p.vx * dt, B.minX, B.maxX);
    // Walls: any solid the body overlaps that is too tall to step onto pushes back.
    const step = p.grounded ? STEP_UP : AIR_STEP;
    for (const b of this.solids()) {
      if (b.top <= p.y + step || b.bottom >= p.y + HEIGHT) continue;
      if (p.x + RADIUS > b.minX && p.x - RADIUS < b.maxX) {
        p.x = oldX <= (b.minX + b.maxX) / 2 ? b.minX - RADIUS : b.maxX + RADIUS;
      }
    }

    reelLimit(this, oldX);

    // Vertical motion: follow surfaces within step height, otherwise fall and land.
    const surfaces = this.surfacesAt(p.x);
    const follow = p.grounded ? surfaces.find((h) => Math.abs(h - oldY) < STEP_UP) : undefined;
    if (follow !== undefined) {
      p.y = follow;
      p.vy = 0;
      p.onCloth = this.isCloth(follow, p.x);
    } else {
      p.grounded = false;
      p.onCloth = false;
      p.vy -= GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.vy > 0) {
        // Ceilings: the underside of a platform stops a jump.
        for (const b of this.solids()) {
          if (p.x + RADIUS <= b.minX || p.x - RADIUS >= b.maxX) continue;
          if (oldY + HEIGHT <= b.bottom + 1e-6 && p.y + HEIGHT > b.bottom) {
            p.y = b.bottom - HEIGHT;
            p.vy = 0;
          }
        }
      } else {
        const land = surfaces.find((h) => h <= oldY + 0.02 && h >= p.y);
        if (land !== undefined) {
          p.y = land;
          p.vy = 0;
          p.grounded = true;
          p.onCloth = this.isCloth(land, p.x);
        }
      }
      const lowest = Math.min(...this.ground().map((b) => b.top));
      if (p.y < lowest - 1) {
        // Safety net: never lose the player below the world.
        p.y = this.groundTops(p.x).sort((a, b) => a - b)[0] ?? lowest;
        p.vy = 0;
        p.grounded = true;
      }
    }
    p.walk += Math.abs(p.vx) * dt * 8;

    // Walking into a return ladder from its foot starts the climb.
    if (move) this.climbLadder(move);

    this.critterStep(dt);

    // Story triggers.
    const region = this.region();
    // Level 3 counts reaching the central rack.
    if (!s.visitedRight && (region === 'right' || region === 'rack')) s.visitedRight = true;
    const latch = L.touchLatch;
    if (latch && !s.unlocked && near(p, latch)) {
      s.unlocked = true;
      this.say('拉動谷底的青色拉環。遠處傳來拆線聲：右岸出口打開了。');
    }
    const E = L.exit;
    if (!L.delivery && s.unlocked && !s.won && region === E.region && Math.abs(p.y - E.y) < 0.05 && p.x >= E.x - 0.1) {
      s.won = true;
      p.vx = 0;
      this.say(
        L.lines?.win
          ? L.lines.win
          : L.rack
            ? '穿過後門。工具架扣在高處，送布小車試著往前走了幾步。'
            : '穿過出口。同一片布當過橋，也當過回家的坡。',
      );
    }
  }
}
