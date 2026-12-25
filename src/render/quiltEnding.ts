import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import type { ClothMesh } from './clothMesh';
import type { CritterView } from './critter';
import { smooth } from './ease';
import type { SceneryHandles } from './placeholders';
import { makeQuiltFold } from './quiltFold';
import type { WorkerView } from './worker';

/**
 * Level 8 ending timeline (seconds from the win): under the quilt until RISE, the camera rises into
 * the bridge, a cloth veil covers the view VEIL_IN…VEIL_OUT and the front shows from FRONT_AT.
 */
export const FLIP = {
  RISE: 3.5,
  VEIL_IN: [3.9, 4.6] as const,
  FRONT_AT: 4.9,
  VEIL_OUT: [5.2, 5.9] as const,
  CHILD: [5.9, 8.0] as const,
  CLIP: 8.3,
  YARN: [8.6, 9.8] as const,
};

/** Level 8's ending: the quilt turns over to level 1's side, and the people sewing under it before that. */
export class QuiltEnding {
  /** Level 8 ending: toggle parts hidden while the front side shows (restored afterwards). */
  private flipHidden: (THREE.Object3D | null)[] = [];
  private fold?: ReturnType<typeof makeQuiltFold>;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.OrthographicCamera,
    private readonly level: LevelData,
    private readonly scenery: SceneryHandles,
    private readonly critter: CritterView,
    private readonly cloth: ClothMesh,
    private readonly worker: WorkerView,
    private readonly ending: { veil: number; caption: string },
    private readonly propsRoot?: THREE.Object3D,
  ) {}

  /**
   * Level 8 ending (H01 §11 08, option B): under the quilt the cart and the raft pass; under the veil
   * the level-8 set gives way to the front (level 1's bridge, the actor on the left bank, the child
   * walking out to clip the window corner, the yarn-ball mouse). The front stays behind the win card
   * until the player stays to look around (roaming) or restarts.
   */
  update(game: Game, endT: number, done: boolean): void {
    const FE = this.level.flipEnding;
    const h = this.scenery.flipEnding;
    if (!FE || !h) return;
    const s = game.state;
    const t = endT;
    const on = s.won && !s.roaming && t >= 0;
    const front = on && t >= FLIP.FRONT_AT;

    // Under: cart along the upper lane, raft along the floor, crossing over the actor.
    const u = on ? smooth(0, FLIP.RISE + 0.8, t) : 0;
    h.cart.visible = h.raft.visible = on && !front;
    h.cart.position.x = lerp(FE.cart.fromX, FE.cart.toX, u);
    h.raft.position.x = lerp(FE.raft.fromX, FE.raft.toX, u);

    // Front: swap the set while the veil covers the view.
    h.front.visible = front;
    const under = !front;
    const sc = this.scenery;
    if (sc.halfWindows) sc.halfWindows.left.visible = sc.halfWindows.right.visible = under;
    for (const r of sc.reelStages) r.handle.visible = r.handle.visible && under;
    for (const l of sc.ladders) l.visible = l.visible && under;
    // Toggle parts are not all reset every frame: hide the visible ones once, give them back after.
    if (front && !this.flipHidden.length) {
      this.critter.sizeEndingYarn(game);
      for (const part of Object.values(sc.toggles))
        for (const o of [part.main, part.extra]) if (o?.visible) this.flipHidden.push(o);
      this.flipHidden.push(null); // marks "stashed" even if none were visible
    }
    if (front) for (const o of this.flipHidden) if (o) o.visible = false;
    if (!front && this.flipHidden.length) {
      for (const o of this.flipHidden) if (o) o.visible = true;
      this.flipHidden = [];
    }
    this.cloth.mesh.visible = this.cloth.seam.visible = under;
    if (front) {
      const a = this.worker;
      a.root.position.set(FE.actorAt.x, FE.actorAt.y, 0);
      a.root.rotation.y = 0.6;
      const c = smooth(FLIP.CHILD[0], FLIP.CHILD[1], t);
      h.child.position.x = lerp(FE.child.fromX, FE.child.toX, c) + 0.34 * smooth(8.31, 8.94, t);
      h.child.rotation.y = -Math.PI / 2 * (1 - smooth(7.68, 8.08, t));
      h.patch.visible = t >= FLIP.CLIP;
      const y = smooth(FLIP.YARN[0], FLIP.YARN[1], t);
      h.yarn.position.x = lerp(FE.yarn.from.x, FE.yarn.to.x, y);
      // A hop onto the rail in the last third.
      const hop = Math.max(0, (y - 0.66) / 0.34);
      h.yarn.position.y = lerp(FE.yarn.from.y, FE.yarn.to.y, hop) + Math.sin(Math.PI * hop) * 0.25;
    }

    if (!on || done) return;
    this.ending.veil = smooth(FLIP.VEIL_IN[0], FLIP.VEIL_IN[1], t) * (1 - smooth(FLIP.VEIL_OUT[0], FLIP.VEIL_OUT[1], t));
    this.ending.caption =
      t > 0.3 && t < FLIP.VEIL_IN[0] ? FE.captions.under : t > FLIP.CHILD[0] && t < FLIP.CLIP ? FE.captions.front : t >= FLIP.CLIP ? FE.captions.clip : '';
  }

  /** The whole picture folds over like a quilt (not with reduced motion: the veil alone). */
  turn(game: Game, endT: number): void {
    const s = game.state;
    if (s.won && !s.roaming && endT >= 3.82 && endT < 5.98 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.fold ??= makeQuiltFold(this.scene);
      this.fold(this.camera, endT);
      this.ending.veil = 0;
    } else this.fold?.(this.camera, -1);
  }

  /** The figures: on the front the child, neighbours and mouse; under the quilt the sewers. */
  act(game: Game, endT: number): void {
    if (!this.propsRoot) return;
    const s = game.state;
    const reverse = this.propsRoot.getObjectByName('reverse_set');
    if (reverse) reverse.visible = !this.scenery.flipEnding?.front.visible;
    const front = this.propsRoot.getObjectByName('ending_front');
    if (front?.visible) {
      const t = endT;
      const stride = Math.sin(16 * (t - 5.9)) * (t > 5.9 && t < 8 ? 1 : 0);
      const clip = smooth(8, 8.3, t) * (1 - smooth(8.38, 8.85, t));
      for (const side of ['L', 'R']) {
        const direction = side === 'L' ? -1 : 1;
        const foot = front.getObjectByName('ending_child_foot_' + side);
        const hand = front.getObjectByName('ending_child_arm_' + side);
        if (foot) foot.rotation.x = direction * stride * 0.52;
        if (hand) {
          hand.rotation.x = -direction * stride * 0.42 - clip * 1.15;
          hand.rotation.z = -direction * clip * 0.52;
        }
      }
      for (const name of ['neighbour_0_arm_R', 'neighbour_2_arm_L']) {
        const arm = front.getObjectByName(name);
        if (arm) arm.rotation.z = (name.endsWith('R') ? 1 : -1) * (1.65 + 0.4 * Math.sin(8 * t));
      }
      const link = front.getObjectByName('mouse_join');
      if (link) {
        link.visible = t >= 9.8;
        link.scale.setScalar(Math.max(0.001, smooth(9.8, 10.23, t)));
      }
      const mouse = front.getObjectByName('critter');
      if (mouse) mouse.position.y = t > 8.6 && t < 9.4 ? 0.068 * Math.abs(Math.sin((t - 8.6) * Math.PI * 5)) : 0;
    }
    const crew = this.propsRoot.getObjectByName('sewers');
    if (crew) {
      crew.visible = s.stage >= 1 || s.won;
      crew.children.forEach((o, i) => {
        o.rotation.z = (i < 2 ? 1 : -1) * (0.08 + 0.06 * Math.sin(s.time * 6 + i)) * (s.won ? 0 : 1);
      });
    }
  }
}
