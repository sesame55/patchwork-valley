import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import { smooth } from './ease';

/** Level 4 ending: the camera sweeps along the finished route before the win card (any key skips). */
export const ENDING_SECONDS = 3.2;
/**
 * H01 §15.7 exit: the camera turns to the exit, the actor walks out (when the win was at the exit) and
 * a cloth veil closes before the win card. Levels with their own ending (4, 8) keep theirs.
 */
export const EXIT = { SECONDS: 1.9, WALK: [0, 1.3] as const, VEIL_IN: [1.0, 1.55] as const, VEIL_OUT: [1.6, 1.9] as const };
/** Next level's opening after "前往下一關": the veil lifts while the actor walks in from the left. */
export const ENTER = { SECONDS: 1.1, FROM: 1.3, VEIL: 0.5 };
/**
 * H01 §18.2 door to a neighbouring level (revisits): a short walk into the door under a quick veil,
 * no map or win card; arriving through a door eases the camera in from that side.
 */
export const DOOR = { WALK: 0.45, VEIL: [0.1, 0.42] as const, DONE: 0.48, SLID: 0.62, ZOOM: 1.3 };
/** A hand-over first shows the basket being taken in, then the exit's veil. */
const HAND_HOLD = 1.6;

/** Coming and going: the walk-in at a level's start, the doors, the walk-out after the win, and the ending's clock. */
export class Passage {
  /** Seconds since the win (−1: not won). */
  endT = -1;
  /** The ending was skipped (level 8: no map loop afterwards). */
  endingSkipped = false;
  /** Exit walk-out: direction (−1/1, 0 = stays) and the actor's extra X this frame. */
  exitDir = 0;
  exitWalk = 0;
  /** Walk-in at the start of a level reached through "前往下一關" (enterT counts up; < 0 off). */
  enterT = -1;
  enterX = 0;
  /** Where the walk-in ends and which way it walks (a door on the right walks in leftward). */
  enterAt?: { x: number; y: number };
  enterDir: 1 | -1 = 1;
  /** Arrived through a door: the camera starts framing that side. */
  enterCam = false;
  /** Leaving through a door: progress (< 0 off), direction, what to do once the veil is shut. */
  doorT = -1;
  private doorDir: 1 | -1 = 1;
  private doorDone?: () => void;
  /** The page's own cloth slides over the view (ui/seam.ts): no veil here, leaving or arriving. */
  private slid = false;

  constructor(private readonly level: LevelData) {}

  /** The ending's clock: starts on the win, stops when a new run begins. */
  tick(game: Game, dt: number): void {
    const p = game.state.player;
    if (!game.state.won) {
      this.endT = -1;
      this.endingSkipped = false;
      return;
    }
    if (this.endT < 0) {
      this.endT = 0;
      // Walk out only when the win happened at the exit itself (not a hand-over or a basket sent).
      const E = this.level.exit;
      const own = this.level.delivery || this.level.flipEnding;
      this.exitDir = !own && Math.abs(p.x - E.x) < 1.2 && Math.abs(p.y - E.y) < 0.3 ? (E.x >= 0 ? 1 : -1) : 0;
    }
    this.endT += dt;
  }

  /**
   * Start the level's walk-in (main.ts): after "前往下一關" from the left to the spawn; through a
   * door (H01 §18.2) to that door's arrival point, from the door's side, with the camera easing in.
   */
  walkIn(at?: { x: number; y: number }, dir: 1 | -1 = 1, door = false, slid = false): void {
    this.slid = slid;
    this.enterT = 0;
    this.enterAt = at;
    this.enterDir = dir;
    this.enterCam = door;
  }

  /** Walk out through a door (H01 §18.2): a quick veil, then `then` once (never twice). */
  doorOut(dir: 1 | -1, then: () => void, slid = false): void {
    if (this.doorT >= 0) return;
    this.slid = slid;
    this.doorT = 0;
    this.doorDir = dir;
    this.doorDone = then;
  }

  /** The first steps of a walk-in (F and Tab wait until the actor stands at the arrival point). */
  get entering(): boolean {
    return this.enterT >= 0 && this.enterT < ENTER.SECONDS;
  }

  /** A door walk-out is running (input is ignored meanwhile). */
  get leaving(): boolean {
    return this.doorT >= 0;
  }

  /** Length of this level's ending (level 4 sweep, level 8 flip), 0 without one. */
  private get endingSeconds(): number {
    return this.level.delivery ? ENDING_SECONDS : (this.level.flipEnding?.seconds ?? EXIT.SECONDS + this.endHold);
  }

  private get endHold(): number {
    return this.level.toggles?.some((t) => t.receiver) ? HAND_HOLD : 0;
  }

  /** The ending has finished (always true in levels without one). */
  get endingDone(): boolean {
    return this.endT >= this.endingSeconds || !this.endingSeconds;
  }

  /** Skip the ending sweep (any key or click). */
  skipEnding(): void {
    if (this.endT >= 0) {
      this.endT = this.endingSeconds;
      this.endingSkipped = true;
    }
  }

  /** Exit walk-out after the win, and the walk-in at a level's start: the actor's extra X. */
  update(game: Game, dt: number): void {
    const s = game.state;
    const p = s.player;
    const exiting = s.won && !s.roaming && !this.level.delivery && !this.level.flipEnding && this.exitDir !== 0;
    this.exitWalk = exiting && !this.endingDone ? this.exitDir * 0.9 * smooth(EXIT.WALK[0], EXIT.WALK[1], this.endT) : 0;
    if (this.doorT >= 0) {
      this.doorT += dt;
      this.exitWalk = this.doorDir * 0.6 * smooth(0, DOOR.WALK, this.doorT);
      this.exitDir = this.doorDir;
      if (this.doorT >= (this.slid ? DOOR.SLID : DOOR.DONE) && this.doorDone) {
        const go = this.doorDone;
        this.doorDone = undefined;
        go();
      }
    }
    if (this.enterT < 0) {
      this.enterX = 0;
      return;
    }
    // Any move of the player's own ends it at once (the veil still lifts).
    const S = this.enterAt ?? this.level.spawn;
    if (Math.abs(p.x - S.x) > 0.02 || !p.grounded) this.enterT = Math.max(this.enterT, ENTER.SECONDS);
    this.enterT += dt;
    // Through a door at an even pace, so a direction still held carries straight on.
    const u = this.enterCam ? Math.min(1, this.enterT / ENTER.SECONDS) : smooth(0, ENTER.SECONDS, this.enterT);
    this.enterX = this.enterT < ENTER.SECONDS ? -this.enterDir * ENTER.FROM * (1 - u) : 0;
    if (this.enterT > ENTER.SECONDS + ENTER.VEIL) this.enterT = -1;
  }

  /** The cloth veil for the exit (closing before the win card) and the walk-in (lifting). */
  veil(game: Game, ending: { veil: number }): void {
    const s = game.state;
    const L = this.level;
    if (s.won && !s.roaming && !L.delivery && !L.flipEnding && this.endT >= 0 && !this.endingDone) {
      const t = this.endT - this.endHold;
      ending.veil = smooth(EXIT.VEIL_IN[0], EXIT.VEIL_IN[1], t) * (1 - smooth(EXIT.VEIL_OUT[0], EXIT.VEIL_OUT[1], t));
    } else if (this.enterT >= 0 && !this.slid) ending.veil = 1 - smooth(0, ENTER.VEIL, this.enterT);
    if (this.doorT >= 0 && !this.slid) ending.veil = smooth(DOOR.VEIL[0], DOOR.VEIL[1], this.doorT);
  }
}
