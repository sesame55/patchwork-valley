import * as THREE from 'three';
import { pointAt } from '../game/cloth';
import type { Game } from '../game/game';
import { WAIST, lineLength, linePoints, lineSnag } from '../game/reel';
import type { LevelData } from '../level/types';
import type { SceneryHandles } from './placeholders';
import type { WorkerView } from './worker';

/** Body line drawing in to the waist after X (the rewind clip is 1 s; the line goes first). */
const REWIND_SECONDS = 0.5;

/** The red threads: 身線 from the handle to the waist, the cloth's stitching thread, and the pull on them (E). */
export class ThreadLines {
  private readonly thread: THREE.Line;
  private readonly threadPos = new Float32Array(6);
  /** 身線: red line handle → waist (sags with slack), and the white ring near the end of its length. */
  private readonly bodyLine: THREE.Line;
  private readonly bodyPos = new Float32Array(16 * 3);
  /** Last hooked frame's line, wound in toward the waist after X (rewindT counts down). */
  private readonly rewindFrom = new Float32Array(16 * 3);
  private rewindT = 0;
  private readonly bodyRing: THREE.Mesh;
  /** Level 6: red dot where the line scrapes a block (缸沿). */
  private readonly snagMark: THREE.Mesh;
  private readonly socketPos = new THREE.Vector3();
  private readonly gripPos = new THREE.Vector3();
  /**
   * 拉一齒 (E): a short pulse per tooth pulled in, so the pull reads as force down the line (H01 §16
   * item 12): pull 0→1→0 over the tooth; the line goes taut and hums, the actor braces back a step,
   * the spool winds in a little, the handle jerks toward the actor and a "喀" ring pops at it.
   */
  private tugT = 0;
  private tugDur = 0.3;
  /** How hard the thread is pulled now, 0–1–0 over a tooth. */
  pull = 0;
  private tugMag = 0;
  /** Bracing back while pulling: the actor's extra X. */
  back = 0;
  private tugTension = -1;
  /** 'reel': a tooth of the body line; 'cloth': E tightening the stitched cloth (bridge or ramp). */
  private tugKind: 'reel' | 'cloth' = 'reel';
  private readonly tugSpark = new THREE.Mesh(
    new THREE.RingGeometry(0.05, 0.085, 24),
    new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, depthWrite: false }),
  );
  private tugHandle?: { node: THREE.Object3D; base: THREE.Vector3 };
  /** Levels 5–6 props: handle_tug (0.45 s, reel_handle only) played once per tooth pulled (H01 §15.11 I). */
  private propsMixer?: THREE.AnimationMixer;
  private handleTug?: THREE.AnimationAction;
  private tugTeeth = 0;
  /**
   * Cloth tightening: the stitching thread, shown only while E pulls it — from the actor's hand to
   * the cloth root, along the cloth's edge to the eyelet — so the bridge rises on a visible thread.
   */
  private readonly tensionPos = new THREE.BufferAttribute(new Float32Array(24 * 3), 3);
  private readonly tensionLine = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', this.tensionPos),
    new THREE.LineBasicMaterial({ color: '#c0392b', transparent: true, depthWrite: false }),
  );

  constructor(
    scene: THREE.Scene,
    private readonly level: LevelData,
    private readonly scenery: SceneryHandles,
    private readonly worker: WorkerView,
    private readonly propsRoot?: THREE.Object3D,
    clips: THREE.AnimationClip[] = [],
  ) {
    const tug = clips.find((c) => c.name === 'handle_tug');
    if (tug && propsRoot?.getObjectByName('reel_handle')) {
      // Its own mixer on the props root, so it never touches reel_wheel / reel_pawl (bound below).
      this.propsMixer = new THREE.AnimationMixer(propsRoot);
      this.handleTug = this.propsMixer.clipAction(tug);
      this.handleTug.setLoop(THREE.LoopOnce, 1);
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(this.bodyPos, 3));
    this.bodyLine = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: '#e0443a' }));
    this.bodyLine.frustumCulled = false;
    this.bodyLine.visible = false;
    this.bodyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.018, 8, 18),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.4 }),
    );
    this.bodyRing.visible = false;
    this.snagMark = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 8),
      new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff3b30', emissiveIntensity: 0.8 }),
    );
    this.snagMark.visible = false;
    scene.add(this.bodyLine, this.bodyRing, this.snagMark);
    this.tugSpark.visible = false;
    scene.add(this.tugSpark);
    this.tensionLine.visible = false;
    this.tensionLine.frustumCulled = false;
    scene.add(this.tensionLine);

    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.threadPos, 3));
    this.thread = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: '#f6e3b8' }));
    this.thread.frustumCulled = false;
    scene.add(this.thread);
  }

  /** Thread cast from the actor to the cloth end while re-stitching. */
  cast(game: Game): void {
    const s = game.state;
    const p = s.player;
    const casting = s.anchor !== 'hang' && s.transition < 1;
    this.thread.visible = casting;
    if (casting) {
      this.threadPos.set([p.x, p.y + 0.4, 0.1, s.end.x, s.end.y, 0.05]);
      this.thread.geometry.attributes.position.needsUpdate = true;
    }
  }

  /** After the actor's pose is final, so the lines leave from this frame's hand and waist. */
  draw(game: Game, dt: number): void {
    this.drawBodyLine(game, dt);
    this.drawTensionLine(game);
  }

  /**
   * 身線: red line from the handle to the character's thread_socket (falls back to the waist
   * offset on the placeholder actor). Visual only — the game measures length from WAIST.
   */
  private drawBodyLine(game: Game, dt: number): void {
    const R = game.reelDef;
    if (!R) return;
    const s = game.state;
    const p = s.player;
    const hooked = s.reel.hooked;
    this.bodyRing.visible = false;
    this.snagMark.visible = false;
    let w = { x: p.x, y: p.y + WAIST, z: 0.12 };
    if (this.worker.socket) {
      this.worker.socket.updateWorldMatrix(true, false);
      const v = this.worker.socket.getWorldPosition(this.socketPos);
      w = { x: v.x, y: v.y, z: v.z };
    }
    if (!hooked) {
      // Wound back (X, a finished stage, the ladder): the last line draws in to the waist.
      const was = this.bodyLine.visible && this.rewindT <= 0;
      if (was && dt > 0) {
        this.rewindFrom.set(this.bodyPos);
        // Not after R (the actor jumped back to the spawn): the line would sweep across the scene.
        const f = this.rewindFrom;
        const far = Math.hypot(f[45] - w.x, f[46] - w.y) > 1;
        this.rewindT = far ? 0 : REWIND_SECONDS;
      }
      if (this.rewindT <= 0) {
        this.bodyLine.visible = false;
        this.rewindT = 0;
        return;
      }
      this.rewindT = Math.max(0, this.rewindT - dt);
      const u = 1 - this.rewindT / REWIND_SECONDS;
      const e = u * u * (3 - 2 * u);
      for (let i = 0; i < 16; i++) {
        const f = this.rewindFrom;
        this.bodyPos.set(
          [f[i * 3] + (w.x - f[i * 3]) * e, f[i * 3 + 1] + (w.y - f[i * 3 + 1]) * e, f[i * 3 + 2] + (w.z - f[i * 3 + 2]) * e],
          i * 3,
        );
      }
      this.bodyLine.geometry.attributes.position.needsUpdate = true;
      this.bodyLine.visible = this.rewindT > 0;
      return;
    }
    this.rewindT = 0;
    this.bodyLine.visible = true;
    // Character GLB: the line runs handle → (post) → glove grip → waist socket (H01 §15.11 H).
    // Visual only; the game still measures from WAIST.
    let grip: { x: number; y: number; z: number } | null = null;
    if (this.worker.grip) {
      this.worker.grip.updateWorldMatrix(true, false);
      const v = this.worker.grip.getWorldPosition(this.gripPos);
      grip = { x: v.x, y: v.y, z: v.z };
    }
    const end = grip ?? w;
    const len = lineLength(game);
    const slack = Math.max(0, R.maxLength - len);
    // Pulling a tooth: the line snaps taut (no sag) and hums, then eases back.
    const sag = Math.min(0.5, slack * 0.25) * (1 - this.pull);
    const hum = 0.014 * this.pull;
    // Fixed points (handle, guide post) taut; only the last span, to the hand (or waist), sags.
    const fixed = linePoints(game).slice(0, -1);
    const a = fixed[fixed.length - 1];
    const n = 16 - fixed.length + 1 - (grip ? 1 : 0);
    fixed.forEach((q, i) => this.bodyPos.set([q.x, q.y, 0.12], i * 3));
    for (let i = 1; i < n; i++) {
      const u = i / (n - 1);
      this.bodyPos.set(
        [
          a.x + (end.x - a.x) * u,
          a.y + (end.y - a.y) * u - 4 * sag * u * (1 - u) + hum * Math.sin(s.time * 70 + u * 9) * Math.sin(Math.PI * u),
          0.12 + (end.z - 0.12) * u,
        ],
        (fixed.length - 1 + i) * 3,
      );
    }
    if (grip) this.bodyPos.set([w.x, w.y, w.z], 15 * 3);
    this.bodyLine.geometry.attributes.position.needsUpdate = true;
    const snag = lineSnag(game);
    if (snag) {
      this.snagMark.visible = true;
      this.snagMark.position.set(snag.x, snag.y, 0.14);
      this.snagMark.scale.setScalar(1 + 0.25 * Math.sin(s.time * 8));
    }
    // H01 §10: in the last stretch before the limit, a white ring shows near the waist.
    if (slack < 0.6) {
      this.bodyRing.visible = true;
      this.bodyRing.position.set(w.x + (a.x - w.x) * 0.08, w.y + (a.y - w.y) * 0.08, w.z + (0.12 - w.z) * 0.08);
    }
  }

  /** 拉一齒: starts a pulse when the hooked line pulls one more tooth in (not Q, not a stage reset). */
  updateTug(game: Game, dt: number): void {
    const R = game.reelDef;
    const s = game.state;
    const r = s.reel;
    const mag = Math.abs(r.teeth);
    if (R && r.hooked && mag > this.tugMag && dt > 0) {
      this.tugKind = 'reel';
      this.tugDur = Math.max(0.25, R.toothSeconds);
      this.tugT = this.tugDur;
      this.worker.playOneShot('pull_tooth', false, this.tugDur);
    }
    // E on a stitched cloth (no body line): the same pulse, pulling the stitching thread.
    const tension = !r.hooked && s.anchor !== 'hang' ? s.tension : -1;
    if (tension >= 0 && this.tugTension >= 0 && tension > this.tugTension + 1e-6 && dt > 0) {
      this.tugKind = 'cloth';
      this.tugDur = 0.35;
      this.tugT = this.tugDur;
      this.worker.playOneShot('pull_tooth', false, this.tugDur);
    }
    this.tugTension = tension;
    this.tugMag = r.hooked ? mag : 0;
    const live = this.tugKind === 'cloth' ? tension >= 0 : r.hooked;
    this.tugT = live ? Math.max(0, this.tugT - dt) : 0;
    const u = this.tugT > 0 ? 1 - this.tugT / this.tugDur : 1;
    this.pull = this.tugT > 0 ? Math.sin(Math.PI * u) : 0;
    // Brace back a step, away from the line's last fixed point (handle or guide post).
    const cloth = this.tugKind === 'cloth';
    const pts = !cloth && R && r.hooked ? linePoints(game) : [];
    const from = cloth ? this.level.cloth.root : pts.length >= 2 ? pts[pts.length - 2] : null;
    const away = from ? (s.player.x >= from.x ? 1 : -1) : 0;
    this.back = away * 0.1 * this.pull;
    // "喀" at the handle: a ring that pops and fades over the first part of the tooth.
    const sp = this.tugSpark;
    // At the handle, or for the cloth at the eyelet the thread runs through.
    const at = cloth ? s.end : R?.handleAt;
    sp.visible = !!at && this.tugT > 0 && u < 0.7;
    if (at && sp.visible) {
      const k = u / 0.7;
      sp.position.set(at.x, at.y, 0.2);
      sp.scale.setScalar(1 + 1.6 * k);
      (sp.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    }
    // The handle jerks toward the actor: the placeholder, or the model's own handle node where nothing
    // else drives its position (levels 2–4 have their handle_tug clip instead).
    if (cloth) return;
    const stageNode = this.level.reelStages ? `reel_handle_${s.stage}` : this.handleTug ? '' : 'reel_handle';
    const node =
      (stageNode && this.propsRoot?.getObjectByName(stageNode)) ||
      (this.level.reelStages ? this.scenery.reelStages[s.stage]?.handle : this.scenery.reelHandle);
    if (this.tugHandle && this.tugHandle.node !== node) {
      this.tugHandle.node.position.copy(this.tugHandle.base);
      this.tugHandle = undefined;
    }
    if (!node) return;
    if (!this.tugHandle) this.tugHandle = { node, base: node.position.clone() };
    node.position.copy(this.tugHandle.base);
    if (this.pull > 0 && from && node.parent) {
      const w = node.getWorldPosition(new THREE.Vector3());
      w.x += away * 0.05 * this.pull;
      node.position.copy(node.parent.worldToLocal(w));
    }
  }

  /** Cloth tightening (E): hand → cloth root → along the cloth → eyelet, fading in and out. */
  private drawTensionLine(game: Game): void {
    const line = this.tensionLine;
    line.visible = this.tugKind === 'cloth' && this.tugT > 0;
    if (!line.visible) return;
    const s = game.state;
    const p = s.player;
    let hand = { x: p.x + this.back, y: p.y + WAIST, z: 0.12 };
    const node = this.worker.grip ?? this.worker.socket;
    if (node) {
      const v = node.getWorldPosition(this.gripPos);
      hand = { x: v.x, y: v.y, z: v.z };
    }
    const shape = game.shape;
    const z = this.level.cloth.width / 2 + 0.02; // the cloth's front edge, in front of its face
    const n = this.tensionPos.count;
    this.tensionPos.setXYZ(0, hand.x, hand.y, hand.z);
    for (let i = 1; i < n; i++) {
      const q = pointAt(shape, (i - 1) / (n - 2));
      this.tensionPos.setXYZ(i, q.x, q.y + 0.03, z);
    }
    this.tensionPos.needsUpdate = true;
    const u = 1 - this.tugT / this.tugDur;
    (line.material as THREE.LineBasicMaterial).opacity = Math.min(1, u * 5, (1 - u) * 4);
  }

  /** Levels 5–6 handle model: one tug each time a tooth is pulled or eased with the line hooked. */
  updateHandleTug(game: Game, dt: number): void {
    if (!this.propsMixer || !this.handleTug) return;
    const r = game.state.reel;
    if (r.hooked && r.teeth !== this.tugTeeth) this.handleTug.reset().play();
    this.tugTeeth = r.teeth;
    this.propsMixer.update(dt);
  }
}
