import type { LevelData, Vec2 } from '../level/types';
import { type Anchor, type ClothShape, STIFF, clamp, heightAtX, lerp, slopeAtX, targetSag } from './cloth';

export const TENSION_STEP = 0.2;
const START_TENSION = 0.2;
const STEP_UP = 0.25;
const GRAVITY = 11;
const JUMP_SPEED = 3.7;
const WALK_SPEED = 2.4;
const RADIUS = 0.16;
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
  /** Standing on the cloth (not on a bank or the valley floor). */
  onCloth: boolean;
}

export type Region = 'left' | 'right' | 'valley' | 'cloth' | 'air';

export interface GameState {
  anchor: Anchor;
  tension: number;
  /** Cloth end moves from origin to the anchor point while transition runs 0 → 1. */
  origin: Vec2;
  end: Vec2;
  transition: number;
  sag: number;
  sagVelocity: number;
  flipped: boolean;
  /** Flap opening progress 0..1 (visual). */
  flap: number;
  unlocked: boolean;
  won: boolean;
  visitedRight: boolean;
  time: number;
  notice: string;
  noticeId: number;
  player: Player;
}

export class Game {
  state!: GameState;

  constructor(readonly level: LevelData) {
    this.reset();
  }

  reset(): void {
    const L = this.level;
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
      visitedRight: false,
      time: 0,
      notice: '',
      noticeId: 0,
      player: { x: L.spawn.x, y: L.spawn.y, vx: 0, vy: 0, grounded: true, facing: 1, walk: 0, lean: 0, onCloth: false },
    };
  }

  private say(text: string): void {
    this.state.notice = text;
    this.state.noticeId++;
  }

  anchorPoint(anchor: Anchor): Vec2 {
    const L = this.level;
    return anchor === 'upper' ? L.eyelets.upper : anchor === 'lower' ? L.eyelets.lower : L.cloth.hangEnd;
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

  clothHeight(x: number): number | null {
    return this.walkable ? heightAtX(this.shape, x) : null;
  }

  // ---------- actions ----------

  thread(anchor: 'upper' | 'lower'): boolean {
    const s = this.state;
    if (s.won) return false;
    if (anchor === 'lower' && !s.flipped) {
      this.say('還找不到背面扣眼。先翻開右岸的掛布看看。');
      return false;
    }
    if (s.anchor === anchor) {
      this.say(anchor === 'upper' ? '布已經接在右岸上扣眼。' : '布已經接在背面扣眼。');
      return false;
    }
    const switching = s.anchor !== 'hang';
    s.origin = { ...s.end };
    s.transition = 0;
    s.anchor = anchor;
    if (anchor === 'upper') {
      this.say(
        (switching ? '拆下背面的線，' : '') +
          (s.tension >= STIFF ? '線穿過上扣眼，布面直接繃緊成橋。' : '線穿過右岸上扣眼。按 E 收線，把布拉緊。'),
      );
    } else {
      this.say((switching ? '拆下右岸的線，' : '') + '布改接到背面低扣眼，從左岸斜斜搭成一道坡。');
    }
    return true;
  }

  cut(): boolean {
    const s = this.state;
    if (s.anchor === 'hang' || s.won) {
      this.say('布沒有接在任何扣眼上。');
      return false;
    }
    s.origin = { ...s.end };
    s.transition = 0;
    s.anchor = 'hang';
    this.say('接線拆開了，布垂回左岸。');
    return true;
  }

  adjustTension(delta: number): boolean {
    const s = this.state;
    if (s.anchor === 'hang') {
      this.say('先把布穿到扣眼上，才能收放線。');
      return false;
    }
    const before = s.tension;
    s.tension = clamp(Math.round((s.tension + delta) * 100) / 100, 0, 1);
    if (s.tension === before) return false;
    if (delta > 0) s.player.lean = 1;
    if (s.anchor === 'upper') {
      if (before < STIFF && s.tension >= STIFF) this.say('啪一聲，布面繃緊了，可以走過去。');
      else if (before >= STIFF && s.tension < STIFF) this.say('線放太鬆，布面垂成深凹，滑到中間就走不出去了。');
      else this.say(delta > 0 ? '收線，布面抬高了一點。' : '放線，布面又垂下一些。');
    } else {
      this.say(delta > 0 ? '收線，坡道變得更平直。' : '放線，坡道往下凹。');
    }
    return true;
  }

  canFlip(): boolean {
    const s = this.state;
    const p = s.player;
    const F = this.level.flap;
    if (s.flipped || !p.grounded) return false;
    const top = p.y >= this.level.bankTop - 0.05 && p.x >= F.triggerTop.minX && p.x <= F.triggerTop.maxX;
    const bottom =
      p.y <= this.level.valleyFloor + 0.3 && p.x >= F.triggerBottom.minX && p.x <= F.triggerBottom.maxX;
    return top || bottom;
  }

  flip(): boolean {
    const s = this.state;
    if (s.flipped) {
      this.say('掛布已經翻開了。');
      return false;
    }
    if (!this.canFlip()) {
      this.say('離掛布太遠。走到右岸邊緣的掛布上方，再翻布。');
      return false;
    }
    s.flipped = true;
    this.say('掛布翻上來了。背面藏著一個青色的低扣眼。');
    return true;
  }

  // ---------- queries ----------

  region(): Region {
    const L = this.level;
    const p = this.state.player;
    if (p.y >= L.bankTop - 0.05 && p.x <= L.leftBank.maxX) return 'left';
    if (p.y >= L.bankTop - 0.05 && p.x >= L.rightBank.minX) return 'right';
    if (p.grounded && p.y <= L.valleyFloor + 0.02) return 'valley';
    if (p.grounded) return 'cloth';
    return 'air';
  }

  /** Height of the fixed ground (bank top or valley floor) at X. */
  groundAt(x: number): number {
    const L = this.level;
    return x <= L.leftBank.maxX || x >= L.rightBank.minX ? L.bankTop : L.valleyFloor;
  }

  /** Walkable heights at X, highest first. */
  surfacesAt(x: number): number[] {
    const out: number[] = [this.groundAt(x)];
    const c = this.clothHeight(x);
    if (c !== null) out.push(c);
    return out.sort((a, b) => b - a);
  }

  // ---------- simulation ----------

  update(dt: number, input: Input): void {
    const s = this.state;
    const L = this.level;
    const p = s.player;
    s.time += s.won ? 0 : dt;

    // Cloth end travels to its anchor; sag eases toward the tension target.
    s.transition = Math.min(1, s.transition + dt * THREAD_SPEED);
    const t = 1 - (1 - s.transition) ** 3;
    const goal = this.anchorPoint(s.anchor);
    s.end = { x: lerp(s.origin.x, goal.x, t), y: lerp(s.origin.y, goal.y, t) };
    const sagGoal = targetSag(s.anchor, s.tension);
    s.sagVelocity += ((sagGoal - s.sag) * SAG_STIFFNESS - s.sagVelocity * SAG_DAMPING) * dt;
    s.sag = Math.max(0, s.sag + s.sagVelocity * dt);
    s.flap = lerp(s.flap, s.flipped ? 1 : 0, Math.min(1, dt * 6));
    p.lean = Math.max(0, p.lean - dt * 1.6);

    // Horizontal motion.
    const move = s.won ? 0 : Math.sign(input.move);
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
    if (input.jump && p.grounded && !s.won) {
      p.vy = JUMP_SPEED;
      p.grounded = false;
    }

    const oldY = p.y;
    p.x = clamp(p.x + p.vx * dt, L.bounds.minX, L.bounds.maxX);
    // Below the bank lip the valley walls hold the player in.
    if (p.y < L.bankTop - STEP_UP) p.x = clamp(p.x, L.leftBank.maxX + RADIUS, L.rightBank.minX - RADIUS);
    // The exit stays stitched shut until the latch is pulled.
    if (!s.unlocked && p.y > L.bankTop - STEP_UP) p.x = Math.min(p.x, L.exit.x - L.exit.halfWidth);

    // Vertical motion: follow surfaces within step height, otherwise fall and land.
    const surfaces = this.surfacesAt(p.x);
    const follow = p.grounded ? surfaces.find((h) => Math.abs(h - oldY) < STEP_UP) : undefined;
    if (follow !== undefined) {
      p.y = follow;
      p.vy = 0;
      p.onCloth = follow === this.clothHeight(p.x) && follow !== this.groundAt(p.x);
    } else {
      p.grounded = false;
      p.onCloth = false;
      p.vy -= GRAVITY * dt;
      p.y += p.vy * dt;
      if (p.vy <= 0) {
        const land = surfaces.find((h) => h <= oldY + 0.02 && h >= p.y);
        if (land !== undefined) {
          p.y = land;
          p.vy = 0;
          p.grounded = true;
          p.onCloth = land === this.clothHeight(p.x) && land !== this.groundAt(p.x);
        }
      }
      if (p.y < L.valleyFloor - 1) {
        // Safety net: never lose the player below the world.
        p.y = L.valleyFloor;
        p.vy = 0;
        p.grounded = true;
      }
    }
    p.walk += Math.abs(p.vx) * dt * 8;

    // Story triggers.
    const region = this.region();
    if (!s.visitedRight && region === 'right') s.visitedRight = true;
    if (!s.unlocked && region === 'valley' && Math.abs(p.x - L.latch.x) < L.latch.radius) {
      s.unlocked = true;
      this.say('拉動谷底的青色拉環。遠處傳來拆線聲：右岸出口打開了。');
    }
    if (s.unlocked && !s.won && region === 'right' && p.x >= L.exit.x - 0.1) {
      s.won = true;
      p.vx = 0;
      this.say('穿過出口。同一片布當過橋，也當過回家的坡。');
    }
  }
}
