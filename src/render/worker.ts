import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import { lineLength } from '../game/reel';
import { type LoadedAssets, fitToHeight } from './assets';
import { type ActorHandles, buildActor } from './placeholders';

/** Character clips that play once over the loops (H01 §15.11 H). */
const ONE_SHOTS = ['pick_thread', 'wrap_post', 'rewind', 'pet', 'land', 'pull_tooth'];
/** Jump / landing: squash-and-stretch length and the dust puffs at the feet. */
const SQUASH_SECONDS = 0.2;
const PUFFS = 8;

/** 小工人: the figure, its clips and gestures, the squash and dust of a jump. Where it stands is the view's. */
export class WorkerView {
  private readonly actor: ActorHandles;
  private mixer: THREE.AnimationMixer | null = null;
  /** Character GLB's line exit point (H01 §10); null on the placeholder actor. */
  socket: THREE.Object3D | null = null;
  /** Character GLB's grip on the left glove: the line runs through it while hooked. */
  grip: THREE.Object3D | null = null;
  private actions: Record<string, THREE.AnimationAction> = {};
  /** Looping clips playing now (one, or walk_legs + feed_upper while feeding on the move). */
  private pose: string[] = [];
  /** One-shot clip playing over the loops (pick_thread, wrap_post, rewind, pet), or ''. */
  private oneShot = '';
  /** Character GLB's thread_amount track (H01 §15.11 H): scrubbed by line length, never switched. */
  private threadAmount: THREE.AnimationAction | null = null;
  private amount = 0;
  /** Previous frame's state, for one-shot edges and feeding (line paying out). */
  private was = { hooked: false, wrapped: false, found: false, len: 0, feed: 0 };
  /** Jump / landing feedback: last frame's footing and fall speed, the squash pulse, the dust. */
  private wasGrounded = true;
  private fallVy = 0;
  private squash = { t: 1, kind: 'land' as 'land' | 'jump', k: 0 };
  private actorScale?: THREE.Vector3;
  private readonly puffs: { mesh: THREE.Mesh; vx: number; vy: number; life: number }[] = [];

  constructor(scene: THREE.Scene, assets: LoadedAssets) {
    this.actor = buildActor();
    if (assets.character) {
      const model = assets.character.scene;
      fitToHeight(model, this.actor.height);
      this.actor.body.clear();
      this.actor.footL.visible = this.actor.footR.visible = false;
      this.actor.body.add(model);
      this.socket = model.getObjectByName('thread_socket') ?? null;
      this.grip = model.getObjectByName('thread_grip') ?? null;
      if (assets.character.animations.length) this.setupClips(model, assets.character.animations);
    }
    scene.add(this.actor.root);
    for (let i = 0; i < PUFFS; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#efe1c2', transparent: true, depthWrite: false }),
      );
      mesh.visible = false;
      scene.add(mesh);
      this.puffs.push({ mesh, vx: 0, vy: 0, life: 0 });
    }
  }

  get root(): THREE.Object3D {
    return this.actor.root;
  }

  /** `moving` 0–1: how much it walks; `critterX`: where the 線團鼠 is, to face it; `pull`: a tooth being pulled, 0–1–0. */
  update(game: Game, dt: number, moving: number, critterX: number | undefined, pull: number): void {
    const p = game.state.player;
    const a = this.actor;
    const k = (rate: number) => Math.min(1, dt * rate);
    this.land(game, dt);
    a.body.position.y = Math.abs(Math.sin(p.walk)) * 0.03 * moving;
    // Lean back while pulling the thread taut, feet planted.
    a.body.rotation.x = this.actions.pull ? 0 : -p.lean * 0.3;
    const swing = Math.sin(p.walk) * moving;
    for (const [foot, dir] of [[a.footL, 1], [a.footR, -1]] as const) {
      const base = foot.userData.base as THREE.Vector3;
      const st = swing * dir;
      foot.position.set(base.x, base.y + Math.max(0, st) * 0.05, base.z + st * 0.08);
    }
    a.armL.rotation.x = -swing * 0.5;
    a.armR.rotation.x = swing * 0.5 + p.lean * 0.8;
    if (this.mixer) {
      this.animate(game, moving, dt, pull);
      // Pet: face the critter while the one-shot plays.
      if (this.oneShot === 'pet' && critterX !== undefined) a.root.rotation.y = lerp(a.root.rotation.y, (critterX >= p.x ? 1 : -1) * 0.6, k(10));
      this.mixer.update(dt);
    }
  }

  /**
   * Character clips (H01 §15.11 H, batch 3). Loops: idle, walk, pull, feed. One-shots (LoopOnce,
   * reset only on the event's edge, fade back when done or interrupted): pick_thread, wrap_post
   * (reversed to unwrap), rewind, pet. thread_amount is its own paused track, scrubbed each frame.
   * Feeding on the move splits the clips: legs from walk (shoes), upper body from feed (arms, head).
   */
  private setupClips(model: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    const mixer = (this.mixer = new THREE.AnimationMixer(model));
    const byName = new Map(clips.map((c) => [c.name.toLowerCase(), c]));
    const node = (t: THREE.KeyframeTrack) => t.name.split('.')[0];
    const part = (name: string, from: string, keep: (n: string) => boolean) => {
      const c = byName.get(from);
      const tracks = c?.tracks.filter((t) => keep(node(t)));
      if (c && tracks?.length) byName.set(name, new THREE.AnimationClip(name, c.duration, tracks));
    };
    part('walk_legs', 'walk', (n) => n.startsWith('Shoe'));
    part('feed_upper', 'feed', (n) => n === 'ArmL' || n === 'ArmR' || n === 'Head');
    for (const [name, clip] of byName) {
      const action = mixer.clipAction(clip);
      if (name === 'pull' && byName.has('pull_tooth')) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      if (name === 'thread_amount') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.play();
        action.paused = true;
        this.threadAmount = action;
      } else {
        if (ONE_SHOTS.includes(name)) {
          action.setLoop(THREE.LoopOnce, 1);
          action.clampWhenFinished = true;
        }
        this.actions[name] = action;
      }
    }
    mixer.addEventListener('finished', (e) => {
      if (this.oneShot && e.action === this.actions[this.oneShot]) {
        e.action.fadeOut(0.2);
        this.oneShot = '';
      }
    });
  }

  playOneShot(name: string, reverse = false, seconds = 0): void {
    const action = this.actions[name];
    if (!action) return;
    if (this.oneShot && this.oneShot !== name) this.actions[this.oneShot]?.fadeOut(0.15);
    action.reset();
    action.timeScale = reverse ? -1 : 1;
    if (reverse) action.time = action.getClip().duration;
    if (seconds) action.timeScale = action.getClip().duration / seconds;
    action.setEffectiveWeight(1).fadeIn(name === 'land' || name === 'pull_tooth' ? 0.04 : 0.15).play();
    this.oneShot = name;
  }

  /** Picks the loops and starts one-shots on state edges; scrubs thread_amount. Before mixer.update. */
  private animate(game: Game, moving: number, dt: number, pull: number): void {
    const s = game.state;
    const p = s.player;
    const r = s.reel;
    const R = game.reelDef;
    const was = this.was;
    const len = R && r.hooked ? lineLength(game) : 0;

    // One-shots, on the frame the state changes (never replayed every frame).
    if (r.hooked && !was.hooked) this.playOneShot('pick_thread');
    else if (!r.hooked && was.hooked) this.playOneShot('rewind');
    else if (r.wrapped !== was.wrapped) this.playOneShot('wrap_post', !r.wrapped);
    if (s.critter.found && !was.found) this.playOneShot('pet');

    // Feeding: the line is paying out (held a moment so it doesn't flicker between frames).
    if (r.hooked && was.hooked && len > was.len + 1e-4) was.feed = 0.25;
    else was.feed = Math.max(0, was.feed - dt);
    const feeding = r.hooked && was.feed > 0 && !!this.actions.feed;

    let want: string[];
    // A one-shot has the upper body to itself; only the legs keep walking under it.
    if (this.oneShot) want = moving > 0.2 ? ['walk_legs'] : [];
    else if (p.lean > 0.1 && this.actions.pull) want = ['pull'];
    else if (feeding && moving > 0.2 && this.actions.walk_legs && this.actions.feed_upper) want = ['walk_legs', 'feed_upper'];
    else if (feeding) want = ['feed'];
    else if (moving > 0.2 && this.actions.walk) want = ['walk'];
    else want = ['idle'];
    want = want.filter((n) => this.actions[n]);
    if (want.join() !== this.pose.join()) {
      for (const n of this.pose) if (!want.includes(n)) this.actions[n].fadeOut(0.2);
      for (const n of want) if (!this.pose.includes(n)) {
        const action = this.actions[n].reset().fadeIn(0.2).play();
        if (n === 'pull' && this.actions.pull_tooth) action.time = action.getClip().duration;
      }
      this.pose = want;
    }

    // thread_amount: the hooked line's share of maxLength; eases back to 0 once unhooked.
    if (this.threadAmount) {
      // A tooth pulled in winds a little line back onto the spool (spool_wrap turns back, thickens).
      const target = R && r.hooked ? Math.min(1, Math.max(0, len / R.maxLength - 0.12 * pull)) : 0;
      this.amount = r.hooked ? target : lerp(this.amount, 0, 1 - Math.exp(-8 * dt));
      this.threadAmount.time = this.amount * this.threadAmount.getClip().duration;
    }

    was.hooked = r.hooked;
    was.wrapped = r.wrapped;
    was.found = s.critter.found;
    was.len = len;
  }

  /** Jump: a quick stretch; landing after a real fall: a squash and a puff of cloth dust at the feet. */
  private land(game: Game, dt: number): void {
    const s = game.state;
    const p = s.player;
    const root = this.actor.root;
    this.actorScale ??= root.scale.clone();
    const climbing = !!s.climb;
    if (!climbing && this.wasGrounded && !p.grounded && p.vy > 0.5) {
      this.squash = { t: 0, kind: 'jump', k: 1 };
      this.puff(p.x, p.y, 2, 0.5);
    }
    if (!climbing && !this.wasGrounded && p.grounded && this.fallVy < -2.5) {
      const k = Math.min(1, Math.max(0.35, (-this.fallVy - 2.5) / 4));
      this.squash = { t: 0, kind: 'land', k };
      if (!this.oneShot) this.playOneShot('land');
      this.puff(p.x, p.y, 2 + Math.round(2 * k), 0.6 + 0.5 * k);
    }
    this.wasGrounded = p.grounded;
    this.fallVy = p.grounded ? 0 : p.vy;
    const q = this.squash;
    q.t = Math.min(1, q.t + dt / SQUASH_SECONDS);
    const e = q.t < 1 ? Math.sin(Math.PI * q.t) * q.k : 0;
    const [sx, sy] = q.kind === 'land' ? [1 + 0.1 * e, 1 - 0.16 * e] : [1 - 0.06 * e, 1 + 0.1 * e];
    root.scale.set(this.actorScale.x * sx, this.actorScale.y * sy, this.actorScale.z * sx);
    for (const f of this.puffs) {
      if (f.life <= 0) continue;
      f.life = Math.max(0, f.life - dt / 0.4);
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.vx *= 1 - Math.min(1, dt * 4);
      f.mesh.scale.setScalar(1 + 1.6 * (1 - f.life));
      (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.7 * f.life;
      f.mesh.visible = f.life > 0;
    }
  }

  /** `n` dust puffs from the feet, spreading both ways at `speed`. */
  private puff(x: number, y: number, n: number, speed: number): void {
    let made = 0;
    for (const f of this.puffs) {
      if (made >= n) break;
      if (f.life > 0) continue;
      const side = made % 2 ? 1 : -1;
      f.mesh.position.set(x + side * 0.06, y + 0.03, 0.18);
      f.vx = side * speed * (0.7 + 0.3 * Math.random());
      f.vy = 0.15 + 0.1 * Math.random();
      f.life = 1;
      f.mesh.visible = true;
      made++;
    }
  }
}
