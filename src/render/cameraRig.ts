import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import { smooth } from './ease';
import type { FestivalView } from './festival';
import { DOOR, ENDING_SECONDS, ENTER, EXIT, type Passage } from './passage';
import { FLIP } from './quiltEnding';
import type { RiverView } from './river';

const HALF_WIDTH = 6.7;
// Play camera centre. 2.3 (was 1.75): less empty cloth under the floors (lowest play height is the
// river at 0 / level 8's half-window at −0.2), more room for roofs and the HUD on top.
const LOOK_AT = new THREE.Vector3(0, 2.3, 0);
const TILT = 0.24;
const OBLIQUE_YAW = -0.42;
const CLOSEUP_ZOOM = 5.5;
const ENDING_ZOOM = 1.45;

/** The camera: what it frames each frame, and screen ↔ world. */
export class CameraRig {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  private yaw = 0;
  oblique = false;
  /** Art-check mode: camera follows the actor at high zoom (URL ?closeup). */
  closeup = false;
  private readonly lookAt = LOOK_AT.clone();
  private zoom = 1;
  width = 1;
  height = 1;
  private readonly raycaster = new THREE.Raycaster();

  constructor(private readonly level: LevelData) {}

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const halfH = (HALF_WIDTH * this.height) / this.width;
    Object.assign(this.camera, { left: -HALF_WIDTH, right: HALF_WIDTH, top: halfH, bottom: -halfH });
    this.camera.updateProjectionMatrix();
  }

  /** `depth`: how far into the back layer the actor is, 0–1. */
  frame(game: Game, dt: number, passage: Passage, depth: number, river: RiverView, festival: FestivalView): void {
    const s = game.state;
    const L = this.level;
    const p = s.player;
    const k = (rate: number) => Math.min(1, dt * rate);

    this.yaw = lerp(this.yaw, this.oblique ? OBLIQUE_YAW : 0, k(6));
    // Close-up art check (?closeup): follow the actor at high zoom.
    let target = this.closeup ? new THREE.Vector3(p.x, p.y + 0.45, 0) : LOOK_AT;
    const up = L.rise;
    if (up && !this.closeup) target = LOOK_AT.clone().setY(LOOK_AT.y + up.lift * smooth(up.from, up.to, p.y));
    let zoom = this.closeup ? CLOSEUP_ZOOM : 1;
    // Level 4 ending: sweep from the station along the track to the dock, then settle back.
    const D = L.delivery;
    const FE = L.flipEnding;
    if (s.won) {
      if (!D && !FE && !passage.endingDone && !s.roaming && !this.closeup) {
        // Turn toward the exit and close in on it while the actor walks out.
        const e = smooth(0, EXIT.VEIL_IN[1], passage.endT);
        const E = L.exit;
        target = new THREE.Vector3(lerp(LOOK_AT.x, E.x * 0.55, e), lerp(LOOK_AT.y, E.y + 0.7, e), 0);
        zoom = lerp(1, 1.45, e);
        // Level 6: the basket at the ramp's foot and the dyer above it, both in the picture.
        if (L.dye) {
          target.set(lerp(LOOK_AT.x, 3.3, e), lerp(LOOK_AT.y, 2.15, e), 0);
          zoom = lerp(1, 1.2, e);
        }
        this.yaw = lerp(this.yaw, (this.oblique ? OBLIQUE_YAW : 0) - 0.22 * Math.sign(E.x || 1), k(3));
      }
      // Not while looking around: a revisit (H01 §18.2) opens already won and must not replay it.
      if (D && !passage.endingDone && !s.roaming) {
        const u = Math.min(1, passage.endT / ENDING_SECONDS);
        const e = u * u * (3 - 2 * u);
        target = new THREE.Vector3(lerp(D.track.fromX, D.track.toX, e), lerp(1.2, 2.4, e), 0);
        zoom = ENDING_ZOOM;
      }
      if (FE && !s.roaming && !this.closeup) {
        // Under: pull back to see both lanes; rise into the bridge; front: frame the bridge and banks.
        const t = passage.endT;
        if (t < FLIP.FRONT_AT) {
          const r = smooth(FLIP.RISE, FLIP.FRONT_AT, t);
          target = new THREE.Vector3(0, lerp(1.9, 2.55, r), 0);
          zoom = lerp(0.9, 1.9, r);
        } else {
          target = new THREE.Vector3(-0.3, 2.75, 0);
          zoom = 1.3;
        }
      }
    }
    // Doors (H01 §18.2): leaving closes in on the door; arriving starts on that side and eases out.
    if (!this.closeup && passage.doorT >= 0) {
      const e = smooth(0, DOOR.WALK, passage.doorT);
      target = new THREE.Vector3(lerp(target.x, p.x * 0.55, e), lerp(target.y, p.y + 0.7, e), 0);
      zoom = lerp(zoom, DOOR.ZOOM, e);
    } else if (!this.closeup && passage.enterCam && passage.enterT >= 0 && passage.enterAt) {
      const e = 1 - smooth(0, ENTER.SECONDS + ENTER.VEIL, passage.enterT);
      target = new THREE.Vector3(lerp(target.x, passage.enterAt.x * 0.55, e), lerp(target.y, passage.enterAt.y + 0.7, e), 0);
      zoom = lerp(zoom, DOOR.ZOOM, e);
      if (passage.enterT === 0) {
        this.lookAt.copy(target);
        this.zoom = zoom;
      }
    }
    // Back layer (H01 §18.13): the camera follows the actor in and closes in a little.
    const BL = L.backLayer;
    if (BL && depth > 0 && !this.closeup) {
      target = new THREE.Vector3(lerp(target.x, p.x * 0.5, depth), lerp(target.y, p.y + 0.55, depth), BL.z * depth);
      zoom = lerp(zoom, BL.zoom, depth);
    }
    if (!this.closeup) zoom = festival.frame(game, target, river.frame(game, target, zoom, dt), dt);
    this.lookAt.lerp(target, dt ? k(passage.endT >= 0 && !passage.endingDone ? 3 : 8) : 1);
    this.zoom = lerp(this.zoom, zoom, dt ? k(4) : 1);
    this.place(river.lift);
  }

  private place(lift: number): void {
    const tilt = TILT + 0.17 * lift;
    const d = 20;
    const at = this.lookAt;
    this.camera.position.set(
      at.x + Math.sin(this.yaw) * Math.cos(tilt) * d,
      at.y + Math.sin(tilt) * d,
      at.z + Math.cos(this.yaw) * Math.cos(tilt) * d,
    );
    this.camera.lookAt(at);
    if (this.camera.zoom !== this.zoom) {
      this.camera.zoom = this.zoom;
      this.camera.updateProjectionMatrix();
    }
    this.camera.updateMatrixWorld();
  }

  /** World point → CSS pixel position inside the canvas. */
  project(x: number, y: number, z = 0): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  /** Where a CSS pixel position meets the play plane (Z = 0), in world units. */
  worldAt(px: number, py: number, z = 0): { x: number; y: number } | null {
    const hit = new THREE.Vector3();
    return this.ray(px, py).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), hit)
      ? { x: hit.x, y: hit.y }
      : null;
  }

  /** The ray under a CSS pixel position. */
  ray(px: number, py: number): THREE.Raycaster {
    const ndc = new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster;
  }
}
