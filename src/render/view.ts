import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import { type LoadedAssets, propsCritter, setShadows } from './assets';
import { BackLayerView } from './backLayer';
import { LastBasket } from './basketTrail';
import { CameraRig } from './cameraRig';
import { ClothMesh } from './clothMesh';
import { CritterView } from './critter';
import { FestivalView } from './festival';
import { attachFinale } from './finale';
import { mountLabels } from './labels';
import { LetterBasket, LetterChange } from './letters';
import { addLights } from './lights';
import { LookView, type Look } from './look';
import { MechanismsView } from './mechanisms';
import { ModelBinding, hidePlaceholders } from './modelBinding';
import { PadMark } from './padMark';
import { Passage } from './passage';
import { PatcherView } from './patcher';
import { type SceneryHandles, buildScenery } from './placeholders';
import { FLIP, QuiltEnding } from './quiltEnding';
import { ReelView } from './reelView';
import { ResidentsView } from './residents';
import { RiverView } from './river';
import { StrayView } from './stray';
import { ThreadLines } from './threadLines';
import { startJob } from './work17';
import { WorkerView } from './worker';

/**
 * The picture: builds the scene and, each frame, asks every part to follow the game's state (H01 §18.70
 * lists the parts). What moves how is in the parts; here only the order and what they share.
 */
export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly scenery: SceneryHandles;
  private readonly cloth: ClothMesh;
  /** Reached from the station before, for the first time: the basket comes in ahead of the worker (05, 07, 08). */
  basketComes = false;
  /** Seconds since it came in (while basketComes). */
  private comeT = 0;
  private readonly rig: CameraRig;
  private readonly camera: THREE.OrthographicCamera;
  private readonly passage: Passage;
  private readonly quilt?: QuiltEnding;
  private readonly mechanisms: MechanismsView;
  private readonly reel: ReelView;
  private readonly worker: WorkerView;
  private readonly lines: ThreadLines;
  private readonly critter: CritterView;
  private readonly patcher: PatcherView;
  private readonly lastBasket: LastBasket;
  private readonly padMark?: PadMark;
  private readonly stray: StrayView;
  private readonly river: RiverView;
  private readonly festival: FestivalView;
  private readonly hitUpper: THREE.Mesh;
  private readonly hitLower: THREE.Mesh;
  /** Codex's mechanism models following the placeholder parts. */
  private propsRoot?: THREE.Object3D;
  private readonly job17?: ReturnType<typeof startJob>;
  private binding: ModelBinding | null = null;
  private finale: ReturnType<typeof attachFinale>;
  /** Level 8 ending overlay for the HUD: cloth veil opacity and the caption line. */
  ending = { veil: 0, caption: '' };
  /** 2.5D back layer (H01 §18.13), when the level has one. */
  readonly back?: BackLayerView;
  /** Residents (H01 §18.11): greybox people and what their errands change. */
  readonly residents: ResidentsView;
  private readonly letterBasket: LetterBasket;
  private readonly letterChange: LetterChange;
  /** Cloth weave and evening light, on the levels that have a look (H01 §18.47). */
  private readonly look?: LookView;
  /** Selection ring (showFocus). */
  private readonly focusRing = new THREE.Mesh(
    new THREE.RingGeometry(0.3, 0.345, 48),
    new THREE.MeshBasicMaterial({ color: '#ffe3a0', transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }),
  );

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly level: LevelData,
    assets: LoadedAssets,
    look?: Look,
  ) {
    this.rig = new CameraRig(level);
    this.camera = this.rig.camera;
    this.passage = new Passage(level);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // 1.25 (was 1.05): the user found the scenes too dark (H01 §16 item 10).
    this.renderer.toneMappingExposure = look?.exposure ?? 1.25;
    this.scene.background = new THREE.Color(look?.background ?? '#1a2240');

    addLights(this.scene, look);
    if (look) {
      const B = level.backLayer;
      this.look = new LookView(look, B && { z: B.z, minX: B.kind === 'hall' ? -Infinity : B.room.minX, maxX: B.kind === 'hall' ? Infinity : B.room.maxX });
      this.scene.add(this.look.root);
    }

    this.job17 = startJob(this.scene, level.id);
    this.lastBasket = new LastBasket(this.scene, level.id);
    this.stray = new StrayView(level, this.scene);
    if (level.reelStages) this.padMark = new PadMark(this.scene);
    this.river = new RiverView(level, this.scene);
    this.festival = new FestivalView(level, this.scene);
    this.scenery = buildScenery(level);
    this.scene.add(this.scenery.root);

    if (assets.scene && assets.props) {
      // All levels: static set + mechanism models; placeholders stay as hidden animation drivers.
      const props = assets.props.scene;
      this.propsRoot = props;
      this.finale = attachFinale(props, level.id);
      const keep = this.scenery.extras.filter(part => {
        // Exploration critter / curio markers: kept until the props GLB has a node of that name.
        if (part.userData.glbName)
          return !(part.userData.glbName === 'critter' ? propsCritter(props) : props.getObjectByName(part.userData.glbName));
        if (part === this.scenery.doorRoll) return !props.getObjectByName('back_door_roll');
        if (part === this.scenery.trialCart) return !props.getObjectByName('trial_cart');
        if (part === this.scenery.patcherSpool) return !props.getObjectByName('rack_spool');
        if (part === this.scenery.patcher) return !props.getObjectByName('patcher');
        return !props.getObjectByName('station_sign');
      });
      hidePlaceholders(this.scenery, keep);
      mountLabels(props, this.scenery, level);
      // Text plates are see-through: no square shadow.
      for (const gltf of [assets.scene, assets.props]) setShadows(gltf.scene, (o) => !!o.userData.curioLabel);
      this.scene.add(assets.scene.scene, assets.props.scene);
      this.binding = new ModelBinding(assets.props.scene, this.scenery, level);
    } else if (assets.scene) {
      const keep = new Set<THREE.Object3D>(this.scenery.props);
      for (const child of this.scenery.root.children) if (!keep.has(child)) child.visible = false;
      setShadows(assets.scene.scene);
      this.scene.add(assets.scene.scene);
    }

    this.worker = new WorkerView(this.scene, assets);

    this.cloth = new ClothMesh(level.cloth.width, level.cloth.thickness, level.id === 'old-sheet-valley' || level.id === 'patch-shop');
    // It bends every frame: threads fixed in the world would slide across it.
    this.cloth.mesh.userData.ownFinish = true;
    if (assets.clothTexture) this.cloth.setTexture(assets.clothTexture);
    if (!level.noBridge) this.scene.add(this.cloth.mesh, this.cloth.seam);

    this.lines = new ThreadLines(this.scene, level, this.scenery, this.worker, this.propsRoot, assets.props?.animations);
    this.critter = new CritterView(this.scene, level, this.scenery, assets, this.propsRoot);
    this.patcher = new PatcherView(level, this.scenery, this.propsRoot, assets.props?.animations);

    if (level.flipEnding)
      this.quilt = new QuiltEnding(this.scene, this.camera, level, this.scenery, this.critter, this.cloth, this.worker, this.ending, this.propsRoot);
    if (level.backLayer) {
      this.back = new BackLayerView(level, room => {
        // Back-layer finds take the model's curio_<id> node when it has one (02 workroom, 04 lane).
        for (const id of (level.toggles ?? []).filter((t) => t.layer).map((t) => t.id)) {
          const parts = this.scenery.toggles[id];
          const item = room.getObjectByName('curio_' + id);
          if (!parts || !item) continue;
          parts.main.visible = false;
          parts.main.removeFromParent();
          parts.main = item;
          if (parts.extra) item.add(parts.extra);
        }
      });
      setShadows(this.back.root);
      this.scene.add(this.back.root);
    }
    this.mechanisms = new MechanismsView(level, this.scenery, this.propsRoot, this.back);
    this.reel = new ReelView(level, this.scenery, this.propsRoot);
    this.residents = new ResidentsView(level);
    this.letterBasket = new LetterBasket(level, this.residents.root);
    this.letterChange = new LetterChange(level, this.residents.root);
    setShadows(this.residents.root);
    this.scene.add(this.residents.root);
    // Flat on the floor; squashed in depth so it reads as a ring round the thing, not a disc.
    this.focusRing.rotation.x = -Math.PI / 2;
    this.focusRing.scale.set(1, 0.7, 1);
    this.focusRing.renderOrder = 5;
    this.focusRing.visible = false;
    this.scene.add(this.focusRing);

    // Generous invisible click targets around the eyelets.
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitUpper = new THREE.Mesh(new THREE.SphereGeometry(0.32), hitMat);
    this.hitUpper.position.copy(this.scenery.upperEyelet.position);
    this.hitLower = new THREE.Mesh(new THREE.SphereGeometry(0.32), hitMat);
    this.hitLower.position.copy(this.scenery.lowerEyelet.position);
    this.scene.add(this.hitUpper, this.hitLower);
  }

  /** The WebGL renderer behind the canvas (unmasked when the browser allows it), for the debug panel. */
  get gpu(): string {
    const gl = this.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  }

  get shadows(): boolean {
    return this.renderer.shadowMap.enabled;
  }

  /**
   * Shadows on or off (quality fallback, H01 §18.9). Models keep their castShadow flags; only the
   * shadow pass is skipped, so turning it back on restores the same look.
   */
  setShadows(on: boolean): void {
    if (this.renderer.shadowMap.enabled === on) return;
    this.renderer.shadowMap.enabled = on;
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
    });
  }

  /** Raised threads on or off (quality fallback). */
  setDetail(on: boolean): void {
    this.look?.setDetail(on);
  }

  setPixelRatio(r: number): void {
    if (this.renderer.getPixelRatio() === r) return;
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(this.rig.width, this.rig.height, false);
  }

  resize(width: number, height: number): void {
    this.rig.resize(width, height);
    this.renderer.setSize(this.rig.width, this.rig.height, false);
  }

  /** Seen from the side at an angle (V). */
  get oblique(): boolean {
    return this.rig.oblique;
  }

  set oblique(on: boolean) {
    this.rig.oblique = on;
  }

  /** Art-check mode: camera follows the actor at high zoom (URL ?closeup). */
  get closeup(): boolean {
    return this.rig.closeup;
  }

  set closeup(on: boolean) {
    this.rig.closeup = on;
  }

  /** World point → CSS pixel position inside the canvas. */
  project(x: number, y: number, z = 0): { x: number; y: number } {
    return this.rig.project(x, y, z);
  }

  /** Where a CSS pixel position meets the play plane (Z = 0), in world units. */
  worldAt(px: number, py: number, z = 0): { x: number; y: number } | null {
    return this.rig.worldAt(px, py, z);
  }

  /**
   * Start the level's walk-in (main.ts): after "前往下一關" from the left to the spawn; through a
   * door (H01 §18.2) to that door's arrival point, from the door's side, with the camera easing in.
   */
  walkIn(at?: { x: number; y: number }, dir: 1 | -1 = 1, door = false, slid = false): void {
    this.passage.walkIn(at, dir, door, slid);
  }

  /** Walk out through a door (H01 §18.2): a quick veil, then `then` once (never twice). */
  doorOut(dir: 1 | -1, then: () => void, slid = false): void {
    this.passage.doorOut(dir, then, slid);
  }

  /** The first steps of a walk-in (F and Tab wait until the actor stands at the arrival point). */
  get entering(): boolean {
    return this.passage.entering;
  }

  /** A door walk-out is running (input is ignored meanwhile). */
  get leaving(): boolean {
    return this.passage.leaving;
  }

  /** The ending has finished (always true in levels without one). */
  get endingDone(): boolean {
    return this.passage.endingDone;
  }

  /** The ending was skipped (level 8: no map loop afterwards). */
  get endingSkipped(): boolean {
    return this.passage.endingSkipped;
  }

  /** Skip the ending sweep (any key or click). */
  skipEnding(): void {
    this.passage.skipEnding();
  }

  render(game: Game, dt: number): void {
    const s = game.state;
    const L = this.level;
    const p = s.player;
    const k = (rate: number) => Math.min(1, dt * rate);

    const depth = this.back ? this.back.depth(game) : 0;
    this.passage.tick(game, dt);
    this.rig.frame(game, dt, this.passage, depth, this.river, this.festival);

    // The scene, on the placeholder parts; then the models take their pose from those.
    this.cloth.update(game.shape, game.passable);
    this.lines.cast(game);
    this.mechanisms.update(game, dt);
    this.reel.update(game, dt, this.passage, this.basketComes ? this.comeT : -1);
    this.critter.update(game, dt);
    this.patcher.update(game, dt, this.passage.endT);
    this.residents.update(game, dt);
    this.letterBasket.update(game, dt);
    this.letterChange.update(game, dt);
    this.lines.updateHandleTug(game, dt);
    // Level 8's wait for the ending below.
    if (!L.flipEnding) this.binding?.update();

    // The worker: where they stand and which way they face.
    const { root } = this.worker;
    const way = this.passage;
    this.lines.updateTug(game, dt);
    way.update(game, dt);
    const passing = way.exitWalk !== 0 || way.enterX !== 0;
    // On a two-way ladder they face it, back to the camera, like stepping into the depth.
    const stepping = s.layerMove ?? (s.climb?.straight ? { to: 1 } : null);
    const moving = passing || stepping ? 1 : Math.min(1, Math.abs(p.vx) / 2) * (p.grounded ? 1 : 0.2);
    root.position.set(p.x + this.lines.back + way.exitWalk + way.enterX, p.y, this.back ? this.back.z(game) : 0);
    const facing = way.exitWalk ? way.exitDir : way.enterX ? way.enterDir : p.facing;
    // Stepping in: turn to walk into the depth (back to the camera); stepping out: face the camera.
    const yaw = stepping ? (stepping.to === 1 ? Math.PI * Math.sign(facing || 1) : 0) : facing * 0.6;
    root.rotation.y = lerp(root.rotation.y, yaw, k(10));
    this.worker.update(game, dt, moving, this.scenery.critter?.position.x, this.lines.pull);

    // Endings and side stories; the last one to set the veil and caption wins.
    this.ending.veil = 0;
    this.ending.caption = '';
    this.quilt?.update(game, way.endT, way.endingDone);
    this.padMark?.update(game);
    this.stray.update(game, depth);
    this.river.update(game, dt);
    this.festival.update(game, dt);
    if (L.delivery) this.ending.caption = this.festival.caption;
    if (L.ferry) Object.assign(this.ending, { caption: this.river.caption, veil: this.river.veil });
    if (this.basketComes) this.comeT += dt;
    const over = this.scenery.flipEnding?.front.visible ? way.endT : -1;
    this.lastBasket.update(game, this.basketComes ? this.comeT : -1, over, FLIP.CLIP, FLIP.CHILD);
    this.quilt?.turn(game, way.endT);
    way.veil(game, this.ending);
    if (L.flipEnding) this.binding?.update();
    this.quilt?.act(game, way.endT);
    this.finale?.(game, way.endT);
    this.job17?.(game, dt);
    this.lines.draw(game, dt);

    if (this.focusRing.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(s.uiTime * 3.2);
      (this.focusRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.25 * pulse;
      this.focusRing.scale.set(1 + 0.05 * pulse, 0.7 + 0.035 * pulse, 1);
    }
    // Fade what stands in front of the back room while the actor is in there.
    // An alley's own people stand behind the walk, so they stay anyway; the front ones fade with the front.
    const BL = L.backLayer;
    const keep = [this.worker.root, this.focusRing, ...(BL?.kind === 'alley' || BL?.kind === 'hall' ? [] : [this.residents.root])];
    this.back?.fade(this.scene, keep, depth);
    if (this.look) {
      const lamp = L.toggles?.find((t) => t.visual === 'lamp');
      this.look.update(this.scene, { lampOn: !lamp || !!s.toggles[lamp.id], time: s.uiTime, inside: depth, front: !!this.scenery.flipEnding?.front.visible });
    }
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * The ring under the selected interaction (H01 §18.10): a thin flat ring on the floor at `at`,
   * warm when F would work, grey when something is still missing; null hides it.
   */
  showFocus(at: { x: number; y: number; z?: number } | null, ready = true): void {
    const r = this.focusRing;
    r.visible = !!at;
    if (!at) return;
    r.position.set(at.x, at.y + 0.02, at.z ?? 0);
    (r.material as THREE.MeshBasicMaterial).color.set(ready ? '#ffe3a0' : '#aab3c8');
  }

  /** Where a resident's speech goes: their own body, or the patcher model they follow. */
  residentPosition(id: string): { x: number; y: number; z: number } | null {
    const r = this.level.residents?.find((x) => x.id === id);
    if (!r) return null;
    if (r.inScene) return r.at;
    return r.follows === 'patcher' ? this.patcherPosition() : this.residents.position(id);
  }

  /** 補丁匠's current world position (they walk), or null. */
  patcherPosition(): { x: number; y: number; z: number } | null {
    return this.patcher.position;
  }

  eyeletScreen(which: 'upper' | 'lower') {
    const o = which === 'upper' ? this.scenery.upperEyelet : this.scenery.lowerEyelet;
    return this.project(o.position.x, o.position.y, o.position.z);
  }

  /** Which eyelet (if any) is under a CSS pixel position. */
  pick(px: number, py: number): 'upper' | 'lower' | null {
    if (this.level.noBridge) return null;
    const hits = this.rig.ray(px, py).intersectObjects([this.hitUpper, this.hitLower]);
    if (!hits.length) return null;
    return hits[0].object === this.hitUpper ? 'upper' : 'lower';
  }
}

