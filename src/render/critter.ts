import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import { loadProgress, yarnPieces } from '../game/progress';
import type { LevelData } from '../level/types';
import { type LoadedAssets, propsCritter, setShadows } from './assets';
import { HIDDEN_LAYER } from './modelBinding';
import type { SceneryHandles } from './placeholders';

/** 線團鼠: seconds of joy before it starts following, and its catch-up speed (actor walks ~2). */
const FOLLOW_DELAY = 1.2;
const FOLLOW_SPEED = 2.6;
/** Yarn ball size for n pieces found (0 → 0.8 … 8 → 1.6 of the model's own size). */
const yarnScale = (n: number) => 0.8 + 0.1 * n;

/** 線團鼠 (H01 §15.5): where it waits, runs and follows, the red thread it leaves and its growing yarn ball. */
export class CritterView {
  /** Exploration critter model (threadtail): its own mixer, clips idle / hop / happy on its children. */
  private mixer?: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private clip = '';
  /** 線團鼠: red thread left on the ground while it runs (wound back once befriended). */
  private readonly trail?: THREE.Line;
  /** Shared 線團鼠 model placed by hand each frame (levels whose props have no critter). */
  private readonly companionRoot?: THREE.Object3D;
  /** Model's yarn ball (scaled with the pieces found; placeholder: yarn_ball). */
  private yarnPack?: THREE.Object3D;
  private yarnBase = new THREE.Vector3(1, 1, 1);
  /** Level 8: the ending mouse's yarn and its size as authored (sizeEndingYarn). */
  private endingYarn?: { node: THREE.Object3D; base: THREE.Vector3 };
  private yarnScale = 0;
  private yarnTarget = 1;
  private yarnFoundSeen: boolean | null = null;
  /** Seconds since befriended this run, and where it is while it follows the actor. */
  private followT = 0;
  private follow = { x: 0, y: 0, facing: 1 };
  /**
   * The following mouse's hop to another level (a ledge, the bridge, across a gap): an arc from
   * `from` to `to` over `dur` seconds. It never walks where there is no ground under it.
   */
  private followHop: { from: { x: number; y: number }; to: { x: number; y: number }; t: number; dur: number } | null = null;

  constructor(
    scene: THREE.Scene,
    private readonly level: LevelData,
    private readonly scenery: SceneryHandles,
    assets: LoadedAssets,
    /** The mechanism models, when the level shows them. */
    private readonly propsRoot?: THREE.Object3D,
  ) {
    // The model replaces the whole placeholder mouse, its white tail line included (hidePlaceholders
    // keeps lines inside props for the shared pull cords).
    const own = propsRoot && propsCritter(propsRoot);
    if (own && scenery.critter) this.adopt(own, assets.props!.animations);
    // Levels 2–8: the shared 線團鼠 (manifest `companion`) when the props carry none. It follows the
    // placeholder's position and turn each frame (update), not through the props binding.
    if (assets.companion && scenery.critter && !this.mixer) {
      const model = assets.companion.scene;
      setShadows(model);
      scene.add(model);
      this.companionRoot = model;
      this.adopt(model.getObjectByName('critter') ?? model, assets.companion.animations);
    }
    if (level.critter) {
      // Visited spots + the critter; dashed and darker than the body line so the two never read alike.
      const n = level.critter.spots.length + 1;
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      this.trail = new THREE.Line(tg, new THREE.LineDashedMaterial({ color: '#a8352a', dashSize: 0.09, gapSize: 0.06 }));
      this.trail.frustumCulled = false;
      this.trail.visible = false;
      scene.add(this.trail);
      this.yarnPack ??= scenery.critter?.getObjectByName('yarn_ball') ?? undefined;
    }
  }

  /** Exploration critter: hops in an arc between spots, faces where it runs, twitches while waiting. */
  update(game: Game, dt: number): void {
    const C = this.level.critter;
    const m = this.scenery.critter;
    if (!C || !m) return;
    const s = game.state;
    const c = s.critter;
    // Level 8: once the ending turns to the front, its own mouse (ending_yarn) takes over.
    const away = !!this.scenery.flipEnding?.front.visible;
    m.visible = !away;
    if (this.companionRoot) this.companionRoot.visible = !away;
    if (away) {
      if (this.trail) this.trail.visible = false;
      return;
    }
    // 線團鼠 (H01 §15.5): after a moment of joy it follows the actor, a step behind, hopping.
    if (!c.found) this.followT = 0;
    else if (this.followT === 0) {
      this.follow = { x: m.position.x, y: C.spots[c.at].y, facing: 1 };
      this.followHop = null;
    }
    if (c.found) this.followT += dt;
    const following = c.found && this.followT > FOLLOW_DELAY;
    const moving = following ? this.stepFollow(game, dt) : false;

    // Model clips (H03 §04.13): hop while running, happy once befriended, idle otherwise. The run
    // arc, facing and happy bounce stay here (copied onto the model by the binding), not in the clips.
    if (this.mixer) {
      const want = c.t < 1 || moving ? 'hop' : c.found && !following ? 'happy' : 'idle';
      if (want !== this.clip && this.actions.has(want)) {
        this.actions.get(this.clip)?.fadeOut(0.15);
        this.actions.get(want)!.reset().fadeIn(0.15).play();
        this.clip = want;
      }
      this.mixer.update(dt);
    }
    const a = C.spots[c.from];
    const b = C.spots[c.at];
    const t = c.t;
    m.position.x = a.x + (b.x - a.x) * t;
    m.position.y = a.y + (b.y - a.y) * t + Math.sin(Math.PI * t) * (0.5 + Math.abs(b.y - a.y) * 0.3);
    m.rotation.y = t < 1 ? (b.x >= a.x ? 0 : Math.PI) : m.rotation.y;
    // Idle: a little sniff; befriended: hops gently in place, then follows.
    const time = s.time;
    m.scale.y = t < 1 ? 1 : 1 + Math.sin(time * 6) * 0.04;
    if (c.found && !following) m.position.y = b.y + Math.abs(Math.sin(time * 4)) * 0.06;
    if (following) {
      const f = this.follow;
      const h = this.followHop;
      if (h) {
        const u = Math.min(1, h.t / h.dur);
        m.position.x = lerp(h.from.x, h.to.x, u);
        m.position.y = lerp(h.from.y, h.to.y, u) + Math.sin(Math.PI * u) * (0.35 + 0.3 * Math.abs(h.to.y - h.from.y));
      } else {
        m.position.x = f.x;
        m.position.y = f.y + (moving ? Math.abs(Math.sin(time * 9)) * 0.08 : 0);
      }
      m.rotation.y = f.facing > 0 ? 0 : Math.PI;
    }
    if (this.companionRoot) {
      this.companionRoot.position.copy(m.position);
      this.companionRoot.rotation.y = m.rotation.y;
    }
    this.drawTrail(game, m);
    this.growYarn(game, dt);
  }

  /**
   * The befriended mouse follows a step behind the actor, on real ground only (H01 §15.5): it walks
   * along its own level, and hops in an arc when the actor is on another level (a ledge, the bridge)
   * or when the next step has no ground under it (a gap). Returns whether it is moving (hop clip).
   */
  private stepFollow(game: Game, dt: number): boolean {
    const s = game.state;
    const p = s.player;
    const f = this.follow;
    const h = this.followHop;
    if (h) {
      h.t += dt;
      f.facing = h.to.x >= h.from.x ? 1 : -1;
      if (h.t >= h.dur) {
        f.x = h.to.x;
        f.y = h.to.y;
        this.followHop = null;
      }
      return true;
    }
    // In the back room (level 2) or mid-air the mouse waits where it is.
    if (s.layer) return false;
    // Nearest walkable height to `y` at `x`, within `tol`.
    const near = (x: number, y: number, tol: number) => {
      let best: number | null = null;
      for (const top of game.surfacesAt(x)) if (Math.abs(top - y) <= tol && (best === null || Math.abs(top - y) < Math.abs(best - y))) best = top;
      return best;
    };
    // Stay on the surface it stands on (the bridge sags and springs).
    const here = near(f.x, f.y, 0.3);
    if (here !== null) f.y = here;
    if (!p.grounded) return false;
    // A step behind the actor, if there is ground there at the actor's height; else at the actor.
    let tx = p.x - p.facing * 0.5;
    let ty = near(tx, p.y, 0.15);
    if (ty === null) {
      tx = p.x;
      ty = p.y;
    }
    const dx = tx - f.x;
    // Far behind (a ladder, a long fall, a reset): catch up at once.
    if (Math.abs(dx) > 4 || Math.abs(ty - f.y) > 2.5 || here === null) {
      f.x = tx;
      f.y = ty;
      return false;
    }
    const hop = (x: number, y: number) => {
      this.followHop = { from: { x: f.x, y: f.y }, to: { x, y }, t: 0, dur: 0.4 + 0.12 * Math.abs(y - f.y) };
      return true;
    };
    // The actor is on another level: hop up or down to them.
    if (Math.abs(ty - f.y) > 0.15) return hop(tx, ty);
    if (Math.abs(dx) <= 0.06) return false;
    const nx = f.x + Math.sign(dx) * Math.min(Math.abs(dx), FOLLOW_SPEED * dt);
    const ny = near(nx, f.y, 0.15);
    f.facing = dx > 0 ? 1 : -1;
    // No ground for the next step (a gap at the same height): hop across to the target.
    if (ny === null) return hop(tx, ty);
    f.x = nx;
    f.y = ny;
    return true;
  }

  /**
   * The 線團鼠 model (props node or shared file) replaces the placeholder mouse, its tail line included:
   * the placeholder stays as the hidden driver. Clips idle / hop / happy that animate only nodes inside
   * it (other levels' props may carry patcher clips); its yarn_pack is scaled by growYarn.
   */
  private adopt(critter: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    this.scenery.critter?.traverse((o) => o.layers.set(HIDDEN_LAYER));
    const mixer = new THREE.AnimationMixer(critter);
    for (const clip of clips) {
      const inside = clip.tracks.every((t) => !!critter.getObjectByName(t.name.split('.')[0]));
      if (inside && ['idle', 'hop', 'happy'].includes(clip.name)) this.actions.set(clip.name, mixer.clipAction(clip));
    }
    if (this.actions.size) this.mixer = mixer;
    const pack = critter.getObjectByName('yarn_pack');
    if (pack) {
      this.yarnPack = pack;
      this.yarnBase.copy(pack.scale);
    }
  }

  /**
   * The red thread the 線團鼠 leaves while it runs: from its first spot through the ones it has left
   * to where it is now. Befriended, it winds back into the ball over ~0.6 s.
   */
  private drawTrail(game: Game, m: THREE.Object3D): void {
    const C = this.level.critter!;
    const line = this.trail;
    if (!line) return;
    const c = game.state.critter;
    const wind = c.found ? Math.min(1, this.followT / 0.6) : 0;
    // Not from an alley: what it crosses in front has faded away there.
    line.visible = (c.at > 0 || c.t < 1) && wind < 1 && !(game.state.layer && ['alley', 'hall'].includes(this.level.backLayer?.kind ?? ''));
    if (!line.visible) return;
    const pts: [number, number][] = C.spots.slice(0, c.from + 1).map((q) => [q.x, q.y + 0.03]);
    pts.push([m.position.x, m.position.y + 0.08]);
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    const [ex, ey] = pts[pts.length - 1];
    for (let i = 0; i < pos.count; i++) {
      const [x, y] = pts[Math.min(i, pts.length - 1)];
      pos.setXYZ(i, lerp(x, ex, wind), lerp(y, ey, wind), C.z);
    }
    pos.needsUpdate = true;
    line.computeLineDistances();
  }

  /**
   * Level 8's ending mouse carries the yarn the player really wound: saved pieces plus this level's if
   * befriended, the same size as the following mouse (H01 §11 08). Set as the front comes up.
   */
  sizeEndingYarn(game: Game): void {
    const h = this.scenery.flipEnding;
    if (!h) return;
    const node = this.propsRoot?.getObjectByName('ending_yarn')?.getObjectByName('yarn_pack') ?? h.yarn.children[1];
    if (!node) return;
    if (!this.endingYarn || this.endingYarn.node !== node) this.endingYarn = { node, base: node.scale.clone() };
    const ids = new Set(loadProgress().found);
    const C = this.level.critter;
    if (C && game.state.critter.found) ids.add(C.id);
    node.scale.copy(this.endingYarn.base).multiplyScalar(yarnScale(yarnPieces(ids).length));
  }

  /** The yarn ball grows with every piece of thread found across the levels (H01 §15.5). */
  private growYarn(game: Game, dt: number): void {
    const pack = this.yarnPack;
    const C = this.level.critter;
    if (!pack || !C) return;
    const found = game.state.critter.found;
    if (this.yarnFoundSeen !== found) {
      // Saved pieces, plus this level's once befriended (the HUD records it a frame later).
      const ids = new Set(loadProgress().found);
      if (found) ids.add(C.id);
      else ids.delete(C.id);
      this.yarnFoundSeen = found;
      this.yarnTarget = yarnScale(yarnPieces(ids).length);
      if (!this.yarnScale) this.yarnScale = this.yarnTarget;
    }
    this.yarnScale = lerp(this.yarnScale, this.yarnTarget, Math.min(1, dt * 3));
    pack.scale.copy(this.yarnBase).multiplyScalar(this.yarnScale);
  }
}
