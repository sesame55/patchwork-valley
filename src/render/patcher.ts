import * as THREE from 'three';
import type { Game } from '../game/game';
import { loadProgress } from '../game/progress';
import type { LevelData } from '../level/types';
import type { SceneryHandles } from './placeholders';

/** 補丁匠 (levels 2 and 4) and what goes with them: the station sign, the trial cart by the back door. */
export class PatcherView {
  private readonly mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private motion = '';
  private signFilled = false;
  private signFilledAfterWin = false;

  constructor(
    private readonly level: LevelData,
    private readonly scenery: SceneryHandles,
    private readonly propsRoot?: THREE.Object3D,
    clips: THREE.AnimationClip[] = [],
  ) {
    const model = propsRoot?.getObjectByName('patcher');
    if (!model) return;
    this.mixer = new THREE.AnimationMixer(model);
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip));
  }

  /** Where they stand now (they walk), or null. */
  get position(): { x: number; y: number; z: number } | null {
    const o = this.scenery.patcher;
    return o ? { x: o.position.x, y: this.level.patcher!.at.y, z: o.position.z } : null;
  }

  /**
   * 補丁匠 walks to the rack and leaves a spool; the station sign shows found patches; the trial cart.
   * `endT`: seconds since the win (−1 before).
   */
  update(game: Game, dt: number, endT: number): void {
    const s = game.state;
    const sc = this.scenery;
    const P = this.level.patcher;
    if (P && sc.patcher) {
      const after = game.patcherAfter;
      const goal = after && P.after?.moveTo !== undefined ? P.after.moveTo : P.at.x;
      const x = sc.patcher.position.x;
      const step = Math.sign(goal - x) * Math.min(Math.abs(goal - x), dt * 1.2);
      sc.patcher.position.x = x + step;
      sc.patcher.rotation.y = step ? (step > 0 ? 0.9 : -0.9) : 0.25;
      sc.patcher.position.y = P.at.y + (step ? Math.abs(Math.sin(s.time * 9)) * 0.03 : 0);
      const task = P.sign ? 'sew' : 'place';
      // Errand done (H01 §18.11): back at the workbench, sewing on repeat.
      const errand = this.level.residents?.find((r) => r.follows === 'patcher');
      const busy = !!errand && game.quests[errand.id] === 'done';
      const motion = step ? 'walk' : busy ? 'sew' : after ? task : 'idle';
      if (motion !== this.motion) {
        this.actions.get(this.motion)?.fadeOut(0.12);
        const action = this.actions.get(motion);
        if (action) {
          if (motion === task && !busy) action.setLoop(THREE.LoopOnce, 1);
          else if (busy && motion === 'sew') action.setLoop(THREE.LoopRepeat, Infinity);
          action.reset().fadeIn(0.12).play();
        }
        this.motion = motion;
      }
      this.mixer?.update(dt);
      if (sc.patcherSpool) sc.patcherSpool.visible = after && Math.abs(goal - sc.patcher.position.x) < 0.05;
    }
    if (sc.signCells && !this.signFilled) this.fillSign();
    // Progress is written by the HUD after this frame: refill a moment into the ending.
    if (sc.signCells && s.won && !this.signFilledAfterWin && endT > 0.3) {
      this.signFilledAfterWin = true;
      this.fillSign();
    }
    if (!s.won) this.signFilledAfterWin = false;
    const C = this.level.cartTrial;
    if (C && sc.trialCart) {
      const e = s.door * s.door * (3 - 2 * s.door);
      sc.trialCart.position.x = C.x + C.distance * e;
      sc.trialCart.rotation.z = Math.abs(game.doorPull - s.door) > 0.01 ? Math.sin(s.time * 14) * 0.02 : 0;
    }
  }

  /** Colour each sign cell found in saved progress. */
  private fillSign(): void {
    const found = new Set(loadProgress().found);
    for (const { id, mesh } of this.scenery.signCells ?? []) {
      (mesh.material as THREE.MeshStandardMaterial).color.set(found.has(id) ? mesh.userData.color : '#4a4660');
    }
    for (const [key, id] of Object.entries({ shop: 'shop-sample', lane: 'lane-seat', ticket: 'plaza-ticket' })) {
      const patch = this.propsRoot?.getObjectByName('sign_patch_' + key);
      if (patch) patch.visible = found.has(id);
    }
    this.signFilled = true;
  }
}
