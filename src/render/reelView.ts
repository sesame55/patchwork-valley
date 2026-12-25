import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import type { LevelData, ReelDef } from '../level/types';
import { CATCH, PAST_DOOR, along, caught, sorterRoute } from './basketTrail';
import { smooth } from './ease';
import { ENTER, type Passage } from './passage';
import type { SceneryHandles } from './placeholders';

/** What the body line works (levels 5–8): the check wheel, bellows, half-windows, sorting disc and the raft. */
export class ReelView {
  /** Level 5: seconds since the basket was handed over in this visit; < 0 not (or long ago: it moved on to 06). */
  private handT = -1;
  private basketWas = '';

  constructor(
    private readonly level: LevelData,
    private readonly scenery: SceneryHandles,
    private readonly propsRoot?: THREE.Object3D,
  ) {}

  /** `comeT`: seconds since the basket came in ahead of the worker from the station before (−1: it didn't). */
  update(game: Game, dt: number, passage: Passage, comeT: number): void {
    const R = game.reelDef;
    if (!R) return;
    const s = game.state;
    const L = this.level;
    const sc = this.scenery;
    const k = (rate: number) => Math.min(1, dt * rate);
    if (!L.reelStages) {
      // Level 8 turns each stage's own wheel below.
      if (sc.reelWheel) sc.reelWheel.rotation.z = -s.reel.anim * (Math.PI / 4);
      if (sc.reelPawl) sc.reelPawl.rotation.z = lerp(sc.reelPawl.rotation.z, s.reel.latched ? 0.25 : -0.5, k(12));
    }
    this.animateDye(game, R);
    this.animateStages(game, dt);
    this.animateSorter(game, R, dt, passage, comeT);
    this.animateFerry(game, R, dt, passage, comeT);
  }

  private animateDye(game: Game, R: ReelDef): void {
    const s = game.state;
    const sc = this.scenery;
    // Level 6: bellows squeeze per tooth; tooth 1 billows the outer cloth, tooth 2 opens the gap.
    const pull = R.teeth ? s.reel.anim / R.teeth : 0;
    if (sc.dyePleats) sc.dyePleats.scale.y = 1 - 0.3 * pull;
    // Outer cloth swings up towards the camera so the return stamp shows (H01 §15.11 B).
    if (sc.dyeOuter) sc.dyeOuter.rotation.x = -1.62 * Math.min(1, s.reel.anim);
    if (sc.dyeGap) sc.dyeGap.visible = s.reel.anim > 1.5 || s.flipped;
    // Baffle lies back into the depth (not sideways over the player); visual only, no collision.
    if (sc.dyeBaffle) sc.dyeBaffle.rotation.x = (-Math.PI / 2) * (s.toggleAnim.baffle ?? 0);
  }

  /** Level 8: each stage's wheel and pawl, the half-windows (done stages stay put), the white line. */
  private animateStages(game: Game, dt: number): void {
    const s = game.state;
    const L = this.level;
    const sc = this.scenery;
    const k = (rate: number) => Math.min(1, dt * rate);
    const stages = L.reelStages;
    if (!stages) return;
    const toothOf = (i: number) =>
      i < s.stage ? (s.stageTeeth[i] ?? stages[i].teeth) : i === s.stage ? s.reel.anim : 0;
    stages.forEach((st, i) => {
      const part = sc.reelStages[i];
      if (!part) return;
      part.wheel.rotation.z = -toothOf(i) * (Math.PI / 4);
      const check = this.propsRoot?.getObjectByName('check_' + i);
      if (check) check.rotation.z = -part.wheel.rotation.z;
      const held = i < s.stage || (i === s.stage && s.reel.latched);
      part.pawl.rotation.z = lerp(part.pawl.rotation.z, held ? 0.25 : -0.5, k(12));
      // A stage's handle shows once whatever hides it is turned over (st.needs).
      part.handle.visible = !st.needs || !!s.toggles[st.needs];
    });
    (L.ladders ?? []).forEach((l, i) => {
      if (sc.ladders[i]) sc.ladders[i].visible = l.afterStage === undefined || s.stage >= l.afterStage;
    });
    const HW = L.halfWindows;
    const hw = sc.halfWindows;
    if (HW && hw) {
      const p0 = Math.min(1, toothOf(0) / stages[0].teeth);
      const p1 = stages[1] ? Math.min(1, toothOf(1) / stages[1].teeth) : 0;
      const cord = this.propsRoot?.getObjectByName('window_lift');
      if (cord) cord.scale.y = 1 + 1.8 * p1 / 0.9;
      hw.left.position.y = lerp(HW.left.fromY, HW.left.toY, p0);
      hw.right.position.y = lerp(HW.right.fromY, HW.right.toY, p1);
      // First stretch after the left half (stage 0), more after the right, the rest while sewing.
      const white = s.won ? 1 : s.stage >= 2 ? 0.5 + 0.5 * s.sew : s.stage >= 1 ? 0.25 : 0;
      hw.white.scale.x = Math.max(0.001, white);
    }
  }

  /** Level 7: the pointer swings up-left (upper outlet) or down-right (lower); the window shows where. */
  private animateSorter(game: Game, R: ReelDef, dt: number, passage: Passage, comeT: number): void {
    const s = game.state;
    const sc = this.scenery;
    const k = (rate: number) => Math.min(1, dt * rate);
    const SO = this.level.sorter;
    if (!SO) return;
    const a = s.reel.anim;
    if (sc.sorterPointer) sc.sorterPointer.rotation.z = a < 0 ? (-a * Math.PI) / 4 : (-a * 3 * Math.PI) / 4;
    if (sc.sorterIcons) {
      sc.sorterIcons.bag.visible = a < -0.5;
      sc.sorterIcons.window.visible = a > 0.5;
    }
    const b = sc.sorterBasket;
    if (!b) return;
    const so = s.sorter;
    const stamp = this.propsRoot?.getObjectByName('basket_postmark');
    if (stamp) stamp.visible = !!so.postmark;
    const basket = this.propsRoot?.getObjectByName('sort_basket');
    if (basket) {
      const t = so.practice >= 0 ? so.practice : so.t;
      const moving = so.basket === 'loop' || so.basket === 'down' || so.practice >= 0;
      basket.rotation.z = moving ? 0.16 * Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI) : 0;
    }
    // After the win the practice mail bag (H01 §17.5 #1) rides the same upper loop in its place.
    const practice = so.practice >= 0;
    const route = sorterRoute(SO, R.pad.maxX, so.basket === 'loop' || practice);
    const tray = route[0];
    const sent = so.basket === 'delivered' && !practice && !game.practiceOffered;
    // Sent on: it waits past the door, then goes out ahead of the worker. Gone on a revisit.
    b.visible = !sent || !s.won || !s.roaming;
    const coming = comeT >= 0 && so.basket === 'tray' && comeT < CATCH.SWING[1];
    if (this.propsRoot) this.propsRoot.userData.catching = coming && comeT < CATCH.SWING[0] + 0.3;
    if (so.basket === 'loop' || so.basket === 'down' || practice) {
      along(route, practice ? so.practice : so.t, b.position);
    } else if (sent) {
      const out = s.won ? PAST_DOOR.ahead * smooth(0, 0.9, passage.endT) : 0;
      b.position.set(lerp(b.position.x, PAST_DOOR.x + out, k(5)), lerp(b.position.y, PAST_DOOR.y, k(9)), lerp(b.position.z, PAST_DOOR.z, k(5)));
    } else if (coming) caught(comeT, tray, b.position);
    else b.position.copy(tray);
  }

  /** Level 5: raft, rails, gate, basket, bells, drive rope. */
  private animateFerry(game: Game, R: ReelDef, dt: number, passage: Passage, comeT: number): void {
    const s = game.state;
    const sc = this.scenery;
    const F = this.level.ferry;
    if (!F) return;
    const f = s.ferry;
    if (sc.raft) sc.raft.position.x = f.raftX;
    if (sc.raftWinder && f.riding && s.river.stop !== 'wait') sc.raftWinder.rotation.z -= 0.2 * f.riding;
    if (sc.raftRails) sc.raftRails.visible = f.riding !== 0;
    if (sc.ferryGate) sc.ferryGate.position.y = F.gate.bottom - f.gate * (F.gate.top - F.gate.bottom - 0.05);
    if (sc.ferryBasket) this.placeFerryBasket(game, F, sc.ferryBasket, dt, passage, comeT >= 0);
    if (sc.ferryBell) {
      const t = s.time - f.bellRung;
      const swing = t >= 0 && t < 1.2 ? Math.sin(t * 18) * 0.5 * (1 - t / 1.2) : 0;
      sc.ferryBell.rotation.z = f.bellFar ? 0 : swing;
      if (sc.ferryBellFar) sc.ferryBellFar.rotation.z = f.bellFar ? swing : 0;
    }
    if (sc.driveRope && sc.raft) {
      const pts = sc.driveRope.geometry.attributes.position as THREE.BufferAttribute;
      const left = f.raftX - F.width / 2;
      pts.setXYZ(0, R.handleAt.x, R.handleAt.y - 0.05, 0.15);
      pts.setXYZ(1, (R.handleAt.x + left) / 2, F.top - 0.05, 0.3);
      pts.setXYZ(2, left, F.top - 0.05, 0.3);
      pts.needsUpdate = true;
    }
  }

  private placeFerryBasket(game: Game, F: NonNullable<LevelData['ferry']>, b: THREE.Object3D, dt: number, passage: Passage, comes: boolean): void {
    const f = game.state.ferry;
    const k = (rate: number) => Math.min(1, dt * rate);
    // Handed over in front of the player it goes up onto the receiving table and stays; on a revisit it has moved on.
    if (f.basket !== 'handed') this.handT = -1;
    else if (this.basketWas === 'raft') this.handT = 0;
    else if (this.handT >= 0) this.handT += dt;
    const back = this.basketWas === 'handed' && f.basket === 'bank';
    this.basketWas = f.basket;
    b.visible = f.basket !== 'handed' || this.handT >= 0;
    if (f.basket === 'handed') {
      const from = f.raftX + 0.35;
      const u = smooth(0, 0.8, this.handT);
      b.position.set(lerp(from, F.tableAt.x, u), lerp(F.basketAt.y, F.tableAt.y, smooth(0, 0.55, this.handT)) + 0.25 * Math.sin(Math.PI * u), lerp(-0.2, F.tableAt.z, u));
    } else {
      const target = f.basket === 'bank' ? { x: F.basketAt.x, z: -0.1 } : { x: f.raftX + 0.35, z: -0.2 };
      // Slides onto the raft when it boards, then rides with it.
      b.position.x = back || (f.basket === 'raft' && Math.abs(b.position.x - target.x) < 0.02) ? target.x : lerp(b.position.x, target.x, k(4));
      b.position.y = F.basketAt.y;
      b.position.z = target.z;
      // In ahead of the worker, in two small hops, to where it waits for the raft.
      if (comes && f.basket === 'bank' && passage.enterT >= 0) {
        const u = Math.min(1, passage.enterT / (ENTER.SECONDS + ENTER.VEIL - 0.1));
        b.position.x = lerp(F.basketAt.x - 1.25, F.basketAt.x, smooth(0, 1, u));
        b.position.y += 0.07 * Math.abs(Math.sin(2 * Math.PI * u));
      }
    }
  }
}
