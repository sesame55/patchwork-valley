import type { Game } from './game';

/**
 * Walking between neighbouring levels (H01 §18.2 保留橫向操作，讓路可以走回去). One level is loaded at a
 * time; a door at a level's edge leads to the paired door of the next level, which places the actor
 * on safe ground beside it, facing away from it. 01↔02↔…↔08 (H01 §18.24, §18.28, §18.34, §18.38): 04→05 plays
 * batch 15's river steps on the way (`trip`); the back layers (02 workroom, 04 lane) are not doors.
 *
 * The table is its own list (never derived from X or nextLevel). Each door names where it is, which
 * finished level opened that stretch of road, and where you stand when you come in through it.
 */
export interface DoorDef {
  id: string;
  /** Level the door is in. */
  level: string;
  /** Walking direction that goes through it: 1 right, −1 left. */
  dir: 1 | -1;
  /** Where you stand to use it (feet height y). */
  zone: { minX: number; maxX: number; y: number };
  /** The paired door on the other side. */
  to: { level: string; door: string };
  /** Arriving through this door: stand here, facing away from it. */
  arrive: { x: number; y: number };
  /** Shown when you come close, e.g. 「往 02 補丁工坊」. */
  label: string;
  /** The stretch of road is mended once this level is finished. */
  opensWhen: string;
  /**
   * The zone lies on the level's own exit: usable only after the win (looking around or revisiting),
   * so a first clear still ends on its win card.
   */
  afterWin?: boolean;
  /** Anchor of the sign over the door. */
  sign: { x: number; y: number };
  /**
   * A crossing with its own film on the way (main.ts): 'river' plays batch 15's river steps (H01 §18.27),
   * full the first time, short on a revisit, instead of the plain walk-out alone.
   */
  trip?: 'river';
}

export const DOORS: DoorDef[] = [
  {
    // 01 right bank: the workshop door past the opened exit gate.
    id: 'valley-east',
    level: 'old-sheet-valley',
    dir: 1,
    zone: { minX: 5.2, maxX: 5.95, y: 2.5 },
    to: { level: 'patch-shop', door: 'shop-west' },
    // Inside the gate on the right bank, short of the old exit trigger (x ≥ 5.2), facing home.
    arrive: { x: 4.4, y: 2.5 },
    label: '往 02 補丁工坊',
    opensWhen: 'old-sheet-valley',
    afterWin: true,
    sign: { x: 5.45, y: 3.55 },
  },
  {
    // 02 left bank: the way you came in, back to the valley's right bank.
    id: 'shop-west',
    level: 'patch-shop',
    dir: -1,
    zone: { minX: -5.6, maxX: -5.05, y: 2.5 },
    to: { level: 'old-sheet-valley', door: 'valley-east' },
    // The usual spawn, clear of the door zone.
    arrive: { x: -4.5, y: 2.5 },
    label: '回 01 舊被單谷',
    opensWhen: 'old-sheet-valley',
    sign: { x: -5.3, y: 3.55 },
  },
  {
    // 02 floor: the back door to the city, past the opened back-door gate (4.2–4.8), on the old exit.
    id: 'shop-east',
    level: 'patch-shop',
    dir: 1,
    zone: { minX: 4.95, maxX: 5.62, y: 0.42 },
    to: { level: 'laundry-lane', door: 'lane-west' },
    // Just inside the open back door, short of the old exit trigger (x ≥ 4.95), facing the workshop.
    arrive: { x: 4.5, y: 0.42 },
    label: '往 03 雙層曬布巷',
    opensWhen: 'patch-shop',
    afterWin: true,
    sign: { x: 5.3, y: 1.55 },
  },
  {
    // 03 alley mouth: back to the workshop's back door.
    id: 'lane-west',
    level: 'laundry-lane',
    dir: -1,
    zone: { minX: -5.95, maxX: -5.5, y: 1.9 },
    to: { level: 'patch-shop', door: 'shop-east' },
    // On the alley, right of the usual spawn (−5.4), short of the step up (−4.4).
    arrive: { x: -4.85, y: 1.9 },
    label: '回 02 補丁工坊',
    opensWhen: 'patch-shop',
    sign: { x: -5.7, y: 2.95 },
  },
  {
    // 03 送布口: the low exit, past the clipped-up sheet (gate 4.6–4.75).
    id: 'lane-east',
    level: 'laundry-lane',
    dir: 1,
    zone: { minX: 5.25, maxX: 5.95, y: 1.1 },
    to: { level: 'patchwork-plaza', door: 'plaza-west' },
    // Past the sheet, short of the old exit trigger (x ≥ 5.25).
    arrive: { x: 4.95, y: 1.1 },
    label: '往 04 百衲布廣場',
    opensWhen: 'laundry-lane',
    afterWin: true,
    sign: { x: 5.6, y: 2.25 },
  },
  {
    // 04 station: the left end of the deck, back into the lane.
    id: 'plaza-west',
    level: 'patchwork-plaza',
    dir: -1,
    zone: { minX: -5.95, maxX: -5.55, y: 2.3 },
    to: { level: 'laundry-lane', door: 'lane-east' },
    // On the station deck, right of the usual spawn (−5.3), left of the patcher's sign (−3.9).
    arrive: { x: -4.95, y: 2.3 },
    label: '回 03 雙層曬布巷',
    opensWhen: 'laundry-lane',
    sign: { x: -5.75, y: 3.35 },
  },
  {
    // 04 收件台: through the hut door on the dock (the old sign there points down to the ferry), down
    // the river steps to the far side of the quilt. Clear of the old sign's reach (5.15–5.65).
    id: 'plaza-east',
    level: 'patchwork-plaza',
    dir: 1,
    zone: { minX: 5.7, maxX: 5.95, y: 3.2 },
    to: { level: 'return-ferry', door: 'ferry-west' },
    // On the dock, right of the receiving spot (4.75), short of the old sign.
    arrive: { x: 5.05, y: 3.2 },
    label: '往 05 回線渡口（河階）',
    opensWhen: 'patchwork-plaza',
    afterWin: true,
    sign: { x: 5.8, y: 4.35 },
    trip: 'river',
  },
  {
    // 05 left bank, its far end: back up the river steps to the plaza's dock.
    id: 'ferry-west',
    level: 'return-ferry',
    dir: -1,
    zone: { minX: -5.5, maxX: -5.15, y: 2 },
    to: { level: 'patchwork-plaza', door: 'plaza-east' },
    // The usual spawn, on solid bank: clear of the foot pad and check (−4.9…−3.8), the raft never
    // reaches it, so it holds wherever the raft is.
    arrive: { x: -3, y: 2 },
    label: '回 04 百衲布廣場（河階）',
    opensWhen: 'patchwork-plaza',
    sign: { x: -5.3, y: 3.05 },
  },
  {
    // 05 right bank: through the dyehouse door, past the receiving table and the dye strips' spot (5.2).
    id: 'ferry-east',
    level: 'return-ferry',
    dir: 1,
    zone: { minX: 5.3, maxX: 5.5, y: 2 },
    to: { level: 'bellows-dyehouse', door: 'dye-west' },
    // Between the table (…3.5) and the strips (4.9…). The raft may be across: the right bank's bell
    // calls it over (ferry.bellFar).
    arrive: { x: 4.6, y: 2 },
    label: '往 06 風箱染坊',
    opensWhen: 'return-ferry',
    afterWin: true,
    sign: { x: 5.2, y: 3.35 },
  },
  {
    // 06 low platform, its left end past the bellows' handle: back to the ferry's right bank.
    id: 'dye-west',
    level: 'bellows-dyehouse',
    dir: -1,
    zone: { minX: -5.95, maxX: -5.65, y: 1.3 },
    to: { level: 'return-ferry', door: 'ferry-east' },
    // The usual spawn: clear of the handle (…−5.15), the post (−4.65) and the rim ladder.
    arrive: { x: -4.9, y: 1.3 },
    label: '回 05 回線渡口',
    opensWhen: 'return-ferry',
    sign: { x: -5.7, y: 2.65 },
  },
  {
    // 06 vat floor, where the basket went: down the ramp and through the gap between the two cloths.
    id: 'dye-east',
    level: 'bellows-dyehouse',
    dir: 1,
    // Between the floor (0.42) and the foot of the ramp (0.54): both count.
    zone: { minX: 1.6, maxX: 2.05, y: 0.48 },
    to: { level: 'inverted-post', door: 'post-west' },
    // On the vat floor, right of the mouse (0.3): walking left takes the wall ladder up to the rim.
    arrive: { x: 1.1, y: 0.42 },
    label: '往 07 倒掛郵局',
    opensWhen: 'bellows-dyehouse',
    afterWin: true,
    sign: { x: 1.7, y: 1.5 },
  },
  {
    // 07 left bank, its far end: back up to the dyehouse's vat.
    id: 'post-west',
    level: 'inverted-post',
    dir: -1,
    zone: { minX: -5.6, maxX: -5.3, y: 2.5 },
    to: { level: 'bellows-dyehouse', door: 'dye-east' },
    // The usual spawn, clear of the road sign (−3.6).
    arrive: { x: -4.8, y: 2.5 },
    label: '回 06 風箱染坊',
    opensWhen: 'bellows-dyehouse',
    sign: { x: -5.3, y: 3.55 },
  },
  {
    // 07 lower floor: past the opened crooked-window door (gate 4.2–4.8), on the old exit.
    id: 'post-east',
    level: 'inverted-post',
    dir: 1,
    zone: { minX: 5.2, maxX: 5.62, y: 0.42 },
    to: { level: 'quilt-reverse', door: 'reverse-west' },
    // In the open doorway, right of the letter's reach (…4.2).
    arrive: { x: 4.5, y: 0.42 },
    label: '往 08 被單的另一面',
    opensWhen: 'inverted-post',
    afterWin: true,
    sign: { x: 5.3, y: 1.55 },
  },
  {
    // 08 left bank, its far end, past the old button's reach (−5.7…). The small door drops you on the
    // valley floor, so you come in at the usual spawn; the way back is up the residents' ladder (or the
    // ramp, before it is there) and left.
    id: 'reverse-west',
    level: 'quilt-reverse',
    dir: -1,
    zone: { minX: -5.95, maxX: -5.72, y: 2.5 },
    to: { level: 'inverted-post', door: 'post-east' },
    arrive: { x: -0.2, y: 0.42 },
    label: '回 07 倒掛郵局',
    opensWhen: 'inverted-post',
    sign: { x: -5.6, y: 3.55 },
  },
];

export const doorsOf = (levelId: string): DoorDef[] => DOORS.filter((d) => d.level === levelId);

/**
 * Coming in through `fromDoor` (?from=): the door of this level it pairs with, or undefined when the
 * source is not a legal neighbour, or the road between them is not mended yet in `finished` (then the
 * level starts at its usual spawn: a hand-typed ?from never skips progress, H01 §18.9).
 */
export function arrivalDoor(levelId: string, fromDoor: string | null, finished: ReadonlySet<string>): DoorDef | undefined {
  if (!fromDoor) return undefined;
  const from = DOORS.find((d) => d.id === fromDoor);
  if (!from || from.to.level !== levelId) return undefined;
  const here = DOORS.find((d) => d.id === from.to.door && d.level === levelId);
  if (!here || here.to.door !== from.id) return undefined;
  // The source door must have been usable: its road mended, and (afterWin) its own level finished.
  if (!finished.has(from.opensWhen) || !finished.has(here.opensWhen)) return undefined;
  if (from.afterWin && !finished.has(from.level)) return undefined;
  return here;
}

/** How far off a door the next station starts loading (render/ahead.ts): about two seconds' walk. */
export const AHEAD_REACH = 5;

/**
 * The door the actor is walking towards, close enough to get its station ready (H01 §18.44), or
 * undefined. Standing still, walking away or a road not mended yet never counts.
 */
export function doorAhead(g: Game, finished: ReadonlySet<string>): DoorDef | undefined {
  const p = g.state.player;
  if (Math.abs(p.vx) < 0.2) return undefined;
  return doorsOf(g.level.id).find((d) => {
    if (d.dir !== Math.sign(p.vx) || !finished.has(d.opensWhen) || (d.afterWin && !g.state.won)) return false;
    const off = d.dir === 1 ? d.zone.minX - p.x : p.x - d.zone.maxX;
    return off > -1 && off < AHEAD_REACH;
  });
}

/** Stand at the arrival point of a door (safe ground, facing into the level). */
export function placeAtDoor(g: Game, door: DoorDef): void {
  const p = g.state.player;
  Object.assign(p, { x: door.arrive.x, y: door.arrive.y, vx: 0, vy: 0, grounded: true, onCloth: false });
  p.facing = door.dir === 1 ? -1 : 1;
}

/** Seconds of walking into an open door before leaving (H01 §18.2: about 0.35 s; walking back cancels). */
export const DOOR_HOLD = 0.35;
/** No leaving right after a level loads. */
export const DOOR_SETTLE = 0.6;

/** Why a door can't be used right now, or '' when it can. */
export function doorBlocked(g: Game, door: DoorDef, finished: ReadonlySet<string>): string {
  const s = g.state;
  if (!finished.has(door.opensWhen)) return '這段路還沒修通';
  if (door.afterWin && !s.won) return '先走完這一關';
  if (g.frozen) return '完成卡還開著';
  if (s.climb || !s.player.grounded) return '先站穩';
  if (s.reel.hooked) return '身線還掛著，先按 X 收回';
  if (s.ferry.riding) return '渡筏還在河上';
  if (s.sorter.basket === 'loop' || s.sorter.basket === 'down' || s.sorter.practice >= 0) return '布籃還在分揀盤上';
  if (g.level.delivery && s.cartStarted && !s.delivered) return '小車還在路上';
  return '';
}

const inZone = (g: Game, d: DoorDef) => {
  const p = g.state.player;
  // Doors are in the play plane only (H01 §18.13): never from the back layer or while stepping.
  if (g.state.layer || g.state.layerMove) return false;
  return Math.abs(p.y - d.zone.y) < 0.1 && p.x >= d.zone.minX && p.x <= d.zone.maxX;
};

/**
 * Per-step door sensing. A door arms only after the actor has stood outside its zone (so arriving
 * never bounces you straight back), then leaving takes DOOR_HOLD seconds of walking into it.
 */
export class DoorSense {
  /** Door whose zone the actor is in (for the sign), if any. */
  near: DoorDef | undefined;
  /** Why `near` can't be used ('' when it can). */
  blocked = '';
  private hold = 0;
  private age = 0;
  private readonly armed = new Set<string>();

  constructor(
    private readonly g: Game,
    private readonly finished: () => ReadonlySet<string>,
  ) {}

  /** Advance one step with the player's move input; returns the door to leave through, if any. */
  step(dt: number, move: number): DoorDef | undefined {
    this.age += dt;
    this.near = undefined;
    this.blocked = '';
    for (const d of doorsOf(this.g.level.id)) {
      if (!inZone(this.g, d)) {
        this.armed.add(d.id);
        continue;
      }
      this.near = d;
      this.blocked = doorBlocked(this.g, d, this.finished());
      const pushing = Math.sign(move) === d.dir;
      if (!pushing || this.blocked || !this.armed.has(d.id) || this.age < DOOR_SETTLE) {
        this.hold = 0;
        return undefined;
      }
      this.hold += dt;
      if (this.hold >= DOOR_HOLD) {
        this.hold = 0;
        this.armed.delete(d.id);
        return d;
      }
      return undefined;
    }
    this.hold = 0;
    return undefined;
  }
}
