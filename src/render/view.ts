import { startJob } from './work17';
import { makeQuiltFold } from './quiltFold';
import { attachFinale } from './finale';
import * as THREE from 'three';
import { heightAtX, lerp } from '../game/cloth';
import type { Game } from '../game/game';
import { toggleReady } from '../game/reel';
import type { LevelData } from '../level/types';
import { type LoadedAssets, propsCritter, setShadows } from './assets';
import { FestivalView } from './festival';
import { RiverView } from './river';
import { CritterView } from './critter';
import { smooth } from './ease';
import { PatcherView } from './patcher';
import { PadMark } from './padMark';
import { StrayView } from './stray';
import { ThreadLines } from './threadLines';
import { WorkerView } from './worker';
import { CATCH, LastBasket, PAST_DOOR, along, caught, sorterRoute } from './basketTrail';
import { LetterBasket, LetterChange } from './letters';
import { LookView, type Look } from './look';
import { ResidentsView } from './residents';
import { BackLayerView } from './backLayer';
import { ClothMesh } from './clothMesh';
import { ModelBinding, hidePlaceholders } from './modelBinding';
import { type SceneryHandles, buildScenery } from './placeholders';

const HALF_WIDTH = 6.7;
// Play camera centre. 2.3 (was 1.75): less empty cloth under the floors (lowest play height is the
// river at 0 / level 8's half-window at −0.2), more room for roofs and the HUD on top.
const LOOK_AT = new THREE.Vector3(0, 2.3, 0);
const TILT = 0.24;
const OBLIQUE_YAW = -0.42;
const CLOSEUP_ZOOM = 5.5;
/** Level 4 ending: the camera sweeps along the finished route before the win card (any key skips). */
const ENDING_SECONDS = 3.2;
/**
 * H01 §15.7 exit: the camera turns to the exit, the actor walks out (when the win was at the exit) and
 * a cloth veil closes before the win card. Levels with their own ending (4, 8) keep theirs.
 */
const EXIT = { SECONDS: 1.9, WALK: [0, 1.3] as const, VEIL_IN: [1.0, 1.55] as const, VEIL_OUT: [1.6, 1.9] as const };
/** A hand-over first shows the basket being taken in, then the exit's veil. */
const HAND_HOLD = 1.6;
/** Next level's opening after "前往下一關": the veil lifts while the actor walks in from the left. */
const ENTER = { SECONDS: 1.1, FROM: 1.3, VEIL: 0.5 };
/**
 * H01 §18.2 door to a neighbouring level (revisits): a short walk into the door under a quick veil,
 * no map or win card; arriving through a door eases the camera in from that side.
 */
const DOOR = { WALK: 0.45, VEIL: [0.1, 0.42] as const, DONE: 0.48, SLID: 0.62, ZOOM: 1.3 };
/**
 * Level 8 ending timeline (seconds from the win): under the quilt until RISE, the camera rises into
 * the bridge, a cloth veil covers the view VEIL_IN…VEIL_OUT and the front shows from FRONT_AT.
 */
const FLIP = {
  RISE: 3.5,
  VEIL_IN: [3.9, 4.6] as const,
  FRONT_AT: 4.9,
  VEIL_OUT: [5.2, 5.9] as const,
  CHILD: [5.9, 8.0] as const,
  CLIP: 8.3,
  YARN: [8.6, 9.8] as const,
};
const ENDING_ZOOM = 1.45;

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  private readonly scenery: SceneryHandles;
  private readonly cloth: ClothMesh;
  /** Exit walk-out: direction (−1/1, 0 = stays) and the actor's extra X this frame. */
  private exitDir = 0;
  private exitWalk = 0;
  /** Walk-in at the start of a level reached through "前往下一關" (enterT counts up; < 0 off). */
  private enterT = -1;
  /** Reached from the station before, for the first time: the basket comes in ahead of the worker (05, 07, 08). */
  basketComes = false;
  /** Seconds since it came in (while basketComes). */
  private comeT = 0;
  /** Level 6: the basket was sent down in this visit; on a revisit it has moved on to 07. */
  private sendSeen = false;
  private sendT = 0;
  private readonly worker: WorkerView;
  private readonly lines: ThreadLines;
  private readonly critter: CritterView;
  private readonly patcher: PatcherView;
  private readonly lastBasket: LastBasket;
  private padMark?: PadMark;
  private readonly stray: StrayView;
  private readonly river: RiverView;
  private readonly festival: FestivalView;
  /** Level 5: seconds since the basket was handed over in this visit; < 0 not (or long ago: it moved on to 06). */
  private handT = -1;
  private basketWas = '';
  private enterX = 0;
  /** Where the walk-in ends and which way it walks (a door on the right walks in leftward). */
  private enterAt?: { x: number; y: number };
  private enterDir: 1 | -1 = 1;
  /** Arrived through a door: the camera starts framing that side. */
  private enterCam = false;
  /** Leaving through a door: progress (< 0 off), direction, what to do once the veil is shut. */
  private doorT = -1;
  private doorDir: 1 | -1 = 1;
  private doorDone?: () => void;
  /** The page's own cloth slides over the view (ui/seam.ts): no veil here, leaving or arriving. */
  private slid = false;
  private readonly raycaster = new THREE.Raycaster();
  private readonly hitUpper: THREE.Mesh;
  private readonly hitLower: THREE.Mesh;
  /** Levels 2–4: Codex's mechanism models following the placeholder parts. */
  private propsRoot?: THREE.Object3D;
  private readonly job17?: ReturnType<typeof startJob>;
  private lowRim?: THREE.MeshStandardMaterial;
  private binding: ModelBinding | null = null;
  private yaw = 0;
  oblique = false;
  /** Art-check mode: camera follows the actor at high zoom (URL ?closeup). */
  closeup = false;
  private readonly lookAt = LOOK_AT.clone();
  private zoom = 1;
  /** Seconds since the level-4 ending began (−1: not running). */
  private fold?: ReturnType<typeof makeQuiltFold>;
  private finale: ReturnType<typeof attachFinale>;
  private endT = -1;
  /** The ending was skipped (level 8: no map loop afterwards). */
  endingSkipped = false;
  /** Level 8 ending: toggle parts hidden while the front side shows (restored afterwards). */
  private flipHidden: (THREE.Object3D | null)[] = [];
  /** Level 8 ending overlay for the HUD: cloth veil opacity and the caption line. */
  ending = { veil: 0, caption: '' };
  private width = 1;
  private height = 1;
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
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    // 1.25 (was 1.05): the user found the scenes too dark (H01 §16 item 10).
    this.renderer.toneMappingExposure = look?.exposure ?? 1.25;
    this.scene.background = new THREE.Color(look?.background ?? '#1a2240');

    // Warm key light from the upper left, cool fill: soft handmade-diorama lighting.
    // Ground bounce warm beige (was a dusky purple #937182) so the shadows read warm, not mauve.
    this.scene.add(new THREE.HemisphereLight(...(look?.sky ?? (['#c9d4ff', '#b89a7e', 1.55] as const))));
    const key = new THREE.DirectionalLight(look?.key.color ?? '#ffe6bf', look?.key.power ?? 2.4);
    key.position.set(...(look?.key.at ?? ([-5, 9, 7] as const)));
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = -8;
    sc.right = 8;
    sc.top = 6;
    sc.bottom = -3;
    sc.near = 1;
    sc.far = 30;
    key.shadow.bias = -0.0008;
    key.shadow.normalBias = 0.02;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(...(look?.rim ?? (['#8fb0ff', 0.6] as const)));
    rim.position.set(6, 4, -5);
    this.scene.add(rim);
    const fill = new THREE.DirectionalLight(...(look?.fill ?? (['#ffecd8', 0.85] as const)));
    fill.position.set(2, 1, 7);
    this.scene.add(fill);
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
      const patcher = props.getObjectByName('patcher');

      const rim = props.getObjectByName('eyelet_lower')?.children[0];
      if (rim instanceof THREE.Mesh && rim.material instanceof THREE.MeshStandardMaterial) {
        this.lowRim = rim.material.clone();
        this.lowRim!.emissive.setHex(0x238576);
        rim.material = this.lowRim;
      }
      const keep = this.scenery.extras.filter(part => {
        // Exploration critter / curio markers: kept until the props GLB has a node of that name.
        if (part.userData.glbName)
          return !(part.userData.glbName === 'critter' ? propsCritter(props) : props.getObjectByName(part.userData.glbName));
        if (part === this.scenery.doorRoll) return !props.getObjectByName('back_door_roll');
        if (part === this.scenery.trialCart) return !props.getObjectByName('trial_cart');
        if (part === this.scenery.patcherSpool) return !props.getObjectByName('rack_spool');
        if (part === this.scenery.patcher) return !patcher;
        return !props.getObjectByName('station_sign');
      });
      hidePlaceholders(this.scenery, keep);
      // Lettering for ✦ finds whose model has none (level 4's old sign): ride on the model's node,
      // above its middle and just in front of its face, so it follows the tilt and hides with it.
      for (const [id, label] of Object.entries(this.scenery.curioLabels)) {
        const toggle = level.toggles?.find((t) => t.id === id);
        // Level 7's route sign (H01 §15.11 J): lettering on the sign's own node, not a curio_ one.
        const node = props.getObjectByName(`curio_${id}`) ?? (toggle?.lettering && props.getObjectByName(toggle.lettering.node));
        if (!node) continue;
        props.updateWorldMatrix(true, true);
        // Level 6's tag: a given spot on a given face (H01 §15.11 I), in that face's own frame.
        const on = toggle?.look?.labelOn ?? toggle?.lettering;
        const face = on && node.getObjectByName(on.node);
        if (on && face) {
          const fs = face.getWorldScale(new THREE.Vector3());
          face.add(label);
          label.position.set(...on.at);
          label.rotation.set(0, 'back' in on && on.back ? Math.PI : 0, 0);
          label.scale.set(1 / (fs.x || 1), 1 / (fs.y || 1), 1 / (fs.z || 1));
          label.layers.set(0);
          continue;
        }
        const box = new THREE.Box3().setFromObject(node);
        const size = box.getSize(new THREE.Vector3());
        const at = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + size.y * 0.7, box.max.z + 0.01);
        const scale = node.getWorldScale(new THREE.Vector3());
        node.add(label);
        label.position.copy(node.worldToLocal(at));
        label.scale.set(1 / (scale.x || 1), 1 / (scale.y || 1), 1 / (scale.z || 1));
        label.layers.set(0);
      }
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
    this.renderer.setSize(this.width, this.height, false);
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.renderer.setSize(this.width, this.height, false);
    const halfH = (HALF_WIDTH * this.height) / this.width;
    Object.assign(this.camera, { left: -HALF_WIDTH, right: HALF_WIDTH, top: halfH, bottom: -halfH });
    this.camera.updateProjectionMatrix();
  }

  private placeCamera(): void {
    const tilt = TILT + 0.17 * this.river.lift;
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

  render(game: Game, dt: number): void {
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
      if (this.endT < 0) {
        this.endT = 0;
        // Walk out only when the win happened at the exit itself (not a hand-over or a basket sent).
        const E = L.exit;
        this.exitDir = !D && !FE && Math.abs(p.x - E.x) < 1.2 && Math.abs(p.y - E.y) < 0.3 ? (E.x >= 0 ? 1 : -1) : 0;
      }
      this.endT += dt;
      if (!D && !FE && !this.endingDone && !s.roaming && !this.closeup) {
        // Turn toward the exit and close in on it while the actor walks out.
        const e = smooth(0, EXIT.VEIL_IN[1], this.endT);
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
      if (D && !this.endingDone && !s.roaming) {
        const u = Math.min(1, this.endT / ENDING_SECONDS);
        const e = u * u * (3 - 2 * u);
        target = new THREE.Vector3(lerp(D.track.fromX, D.track.toX, e), lerp(1.2, 2.4, e), 0);
        zoom = ENDING_ZOOM;
      }
      if (FE && !s.roaming && !this.closeup) {
        // Under: pull back to see both lanes; rise into the bridge; front: frame the bridge and banks.
        const t = this.endT;
        if (t < FLIP.FRONT_AT) {
          const r = smooth(FLIP.RISE, FLIP.FRONT_AT, t);
          target = new THREE.Vector3(0, lerp(1.9, 2.55, r), 0);
          zoom = lerp(0.9, 1.9, r);
        } else {
          target = new THREE.Vector3(-0.3, 2.75, 0);
          zoom = 1.3;
        }
      }
    } else {
      this.endT = -1;
      this.endingSkipped = false;
    }
    // Doors (H01 §18.2): leaving closes in on the door; arriving starts on that side and eases out.
    if (!this.closeup && this.doorT >= 0) {
      const e = smooth(0, DOOR.WALK, this.doorT);
      target = new THREE.Vector3(lerp(target.x, p.x * 0.55, e), lerp(target.y, p.y + 0.7, e), 0);
      zoom = lerp(zoom, DOOR.ZOOM, e);
    } else if (!this.closeup && this.enterCam && this.enterT >= 0 && this.enterAt) {
      const e = 1 - smooth(0, ENTER.SECONDS + ENTER.VEIL, this.enterT);
      target = new THREE.Vector3(lerp(target.x, this.enterAt.x * 0.55, e), lerp(target.y, this.enterAt.y + 0.7, e), 0);
      zoom = lerp(zoom, DOOR.ZOOM, e);
      if (this.enterT === 0) {
        this.lookAt.copy(target);
        this.zoom = zoom;
      }
    }
    // Back layer (H01 §18.13): the camera follows the actor in and closes in a little.
    const BL = L.backLayer;
    const depth = this.back ? this.back.depth(game) : 0;
    if (BL && depth > 0 && !this.closeup) {
      target = new THREE.Vector3(lerp(target.x, p.x * 0.5, depth), lerp(target.y, p.y + 0.55, depth), BL.z * depth);
      zoom = lerp(zoom, BL.zoom, depth);
    }
    if (!this.closeup) zoom = this.festival.frame(game, target, this.river.frame(game, target, zoom, dt), dt);
    this.lookAt.lerp(target, dt ? k(this.endT >= 0 && !this.endingDone ? 3 : 8) : 1);
    this.zoom = lerp(this.zoom, zoom, dt ? k(4) : 1);
    this.placeCamera();

    this.cloth.update(game.shape, game.passable);

    this.lines.cast(game);

    // Cover, latch, door, workshop props.
    const sc = this.scenery;
    if (L.cover) {
      // Flip up and slide back: open, the cloth stands behind the actor, not through them.
      sc.flapPivot.rotation.x = L.cover.openAngle * s.flap;
      sc.flapPivot.position.z = lerp(L.cover.z, L.cover.openZ ?? -0.3, smooth(0, 0.6, s.flap));
    }
    for (const c of sc.coverCords) c.visible = !s.flipped;
    if (sc.latchRing) {
      sc.latchRing.position.y = lerp(sc.latchRing.position.y, s.unlocked ? 0.75 : 0.42, k(5));
      sc.latchRing.rotation.z = s.unlocked ? 0.6 : Math.sin(s.time * 2) * 0.08;
    }
    // Level 2 drives the door from its opening progress; level 1 opens it when unlocked.
    const open = L.doorBar ? s.door : s.unlocked ? 1 : 0;
    const door = sc.doorPanel;
    if (door && sc.doorRoll) {
      door.scale.y = L.doorBar ? Math.max(0.06, 1 - open) : lerp(door.scale.y, open ? 0.06 : 1, k(3));
      sc.doorRoll.visible = door.scale.y < 0.95;
    }
    this.animateToggles(game, dt);
    this.animateDelivery(game);
    this.animateReel(game, k, dt);
    this.critter.update(game, dt);
    this.patcher.update(game, dt, this.endT);
    this.residents.update(game, dt);
    this.letterBasket.update(game, dt);
    this.letterChange.update(game, dt);
    this.lines.updateHandleTug(game, dt);

    const R = L.rack;
    if (R && sc.rack && sc.pulley && sc.rackRope) {
      const y = R.restY + R.lift * s.rack;
      sc.rack.position.y = y;
      sc.pulley.rotation.z = -s.rack * 4;
      const e = L.eyelets.upper;
      const P = R.pulley;
      const rx = (R.minX + R.maxX) / 2;
      const pts = sc.rackRope.geometry.attributes.position as THREE.BufferAttribute;
      pts.setXYZ(0, e.x + 0.06, e.y + 0.12, 0);
      // Rope wraps the pulley from the eyelet's side to the rack's side.
      const side = e.x >= P.x ? 0.22 : -0.22;
      pts.setXYZ(1, P.x + side, P.y, P.z + 0.05);
      pts.setXYZ(2, P.x - side, P.y, P.z + 0.05);
      pts.setXYZ(3, rx, y + 0.9, R.z);
      pts.needsUpdate = true;
    }
    if (sc.checkPawl) sc.checkPawl.rotation.z = lerp(sc.checkPawl.rotation.z, s.latched ? -0.15 : 0.7, k(12));
    if (sc.doorBar) {
      sc.doorBar.userData.baseX ??= sc.doorBar.position.x;
      sc.doorBar.position.x = lerp(sc.doorBar.position.x, sc.doorBar.userData.baseX - (s.doorOpening ? 0.6 : 0), k(6));
    }
    if (sc.sample) sc.sample.visible = !s.sample;
    const eye = this.scenery.lowerEyelet as THREE.Mesh;
    (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = game.lowerOpen
      ? 1 + Math.sin(s.time * 4) * 0.6
      : 0.3;

    if (!L.flipEnding) this.binding?.update();
    if (this.lowRim) this.lowRim.emissiveIntensity = game.lowerOpen ? 0.65 + 0.25 * Math.sin(s.time * 4) : 0;

    // Actor.
    const a = this.worker;
    this.lines.updateTug(game, dt);
    this.updatePassage(game, dt);
    const passing = this.exitWalk !== 0 || this.enterX !== 0;
    // On a two-way ladder they face it, back to the camera, like stepping into the depth.
    const stepping = s.layerMove ?? (s.climb?.straight ? { to: 1 } : null);
    const moving = passing || stepping ? 1 : Math.min(1, Math.abs(p.vx) / 2) * (p.grounded ? 1 : 0.2);
    a.root.position.set(p.x + this.lines.back + this.exitWalk + this.enterX, p.y, this.back ? this.back.z(game) : 0);
    const facing = this.exitWalk ? this.exitDir : this.enterX ? this.enterDir : p.facing;
    // Stepping in: turn to walk into the depth (back to the camera); stepping out: face the camera.
    const yaw = stepping ? (stepping.to === 1 ? Math.PI * Math.sign(facing || 1) : 0) : facing * 0.6;
    a.root.rotation.y = lerp(a.root.rotation.y, yaw, k(10));
    this.worker.update(game, dt, moving, this.scenery.critter?.position.x, this.lines.pull);
    this.animateFlipEnding(game);
    this.padMark?.update(game);
    this.stray.update(game, this.back ? this.back.depth(game) : 0);
    this.river.update(game, dt);
    this.festival.update(game, dt);
    if (L.delivery) this.ending.caption = this.festival.caption;
    if (L.ferry) Object.assign(this.ending, { caption: this.river.caption, veil: this.river.veil });
    if (this.basketComes) this.comeT += dt;
    const over = this.scenery.flipEnding?.front.visible ? this.endT : -1;
    this.lastBasket.update(game, this.basketComes ? this.comeT : -1, over, FLIP.CLIP, FLIP.CHILD);
    if (L.flipEnding && s.won && !s.roaming && this.endT >= 3.82 && this.endT < 5.98 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.fold ??= makeQuiltFold(this.scene);
      this.fold(this.camera, this.endT);
      this.ending.veil = 0;
    } else this.fold?.(this.camera, -1);
    this.passageVeil(game);
    if (L.flipEnding && this.propsRoot) {
      this.binding?.update();
      const reverse = this.propsRoot.getObjectByName('reverse_set');
      if (reverse) reverse.visible = !this.scenery.flipEnding?.front.visible;
      const front = this.propsRoot.getObjectByName('ending_front');
      if (front?.visible) {
        const t = this.endT;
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
    this.finale?.(game, this.endT);
    this.job17?.(game, dt);
    this.lines.draw(game, dt);

    if (this.focusRing.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(s.uiTime * 3.2);
      (this.focusRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.25 * pulse;
      this.focusRing.scale.set(1 + 0.05 * pulse, 0.7 + 0.035 * pulse, 1);
    }
    // Fade what stands in front of the back room while the actor is in there.
    // An alley's own people stand behind the walk, so they stay anyway; the front ones fade with the front.
    const keep = [this.worker.root, this.focusRing, ...(BL?.kind === 'alley' || BL?.kind === 'hall' ? [] : [this.residents.root])];
    this.back?.fade(this.scene, keep, depth);
    if (this.look) {
      const lamp = L.toggles?.find((t) => t.visual === 'lamp');
      this.look.update(this.scene, { lampOn: !lamp || !!s.toggles[lamp.id], time: s.uiTime, inside: depth, front: !!this.scenery.flipEnding?.front.visible });
    }
    this.renderer.render(this.scene, this.camera);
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

  /** A door walk-out is running (input is ignored meanwhile). */
  get leaving(): boolean {
    return this.doorT >= 0;
  }

  /** Exit walk-out after the win, and the walk-in at a level's start: the actor's extra X. */
  private updatePassage(game: Game, dt: number): void {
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
  private passageVeil(game: Game): void {
    const s = game.state;
    const L = this.level;
    if (s.won && !s.roaming && !L.delivery && !L.flipEnding && this.endT >= 0 && !this.endingDone) {
      const t = this.endT - this.endHold;
      this.ending.veil = smooth(EXIT.VEIL_IN[0], EXIT.VEIL_IN[1], t) * (1 - smooth(EXIT.VEIL_OUT[0], EXIT.VEIL_OUT[1], t));
    } else if (this.enterT >= 0 && !this.slid) this.ending.veil = 1 - smooth(0, ENTER.VEIL, this.enterT);
    if (this.doorT >= 0 && !this.slid) this.ending.veil = smooth(DOOR.VEIL[0], DOOR.VEIL[1], this.doorT);
  }

  /** Level 5: body line, check wheel and pawl, raft, rails, gate, basket, bell, drive rope. */
  private animateReel(game: Game, k: (rate: number) => number, dt: number): void {
    const L = this.level;
    const R = game.reelDef;
    if (!R) return;
    const s = game.state;
    const sc = this.scenery;

    if (!L.reelStages) {
      // Level 8 turns each stage's own wheel below.
      if (sc.reelWheel) sc.reelWheel.rotation.z = -s.reel.anim * (Math.PI / 4);
      if (sc.reelPawl) sc.reelPawl.rotation.z = lerp(sc.reelPawl.rotation.z, s.reel.latched ? 0.25 : -0.5, k(12));
    }

    // Level 6: bellows squeeze per tooth; tooth 1 billows the outer cloth, tooth 2 opens the gap.
    const pull = R.teeth ? s.reel.anim / R.teeth : 0;
    if (sc.dyePleats) sc.dyePleats.scale.y = 1 - 0.3 * pull;
    // Outer cloth swings up towards the camera so the return stamp shows (H01 §15.11 B).
    if (sc.dyeOuter) sc.dyeOuter.rotation.x = -1.62 * Math.min(1, s.reel.anim);
    if (sc.dyeGap) sc.dyeGap.visible = s.reel.anim > 1.5 || s.flipped;
    // Baffle lies back into the depth (not sideways over the player); visual only, no collision.
    if (sc.dyeBaffle) sc.dyeBaffle.rotation.x = (-Math.PI / 2) * (s.toggleAnim.baffle ?? 0);

    // Level 8: each stage's wheel and pawl, the half-windows (done stages stay put), the white line.
    const stages = L.reelStages;
    if (stages) {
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

    // Level 7: the pointer swings up-left (upper outlet) or down-right (lower); the window shows where.
    const SO = L.sorter;
    if (SO) {
      const a = s.reel.anim;
      if (sc.sorterPointer) sc.sorterPointer.rotation.z = a < 0 ? (-a * Math.PI) / 4 : (-a * 3 * Math.PI) / 4;
      if (sc.sorterIcons) {
        sc.sorterIcons.bag.visible = a < -0.5;
        sc.sorterIcons.window.visible = a > 0.5;
      }
      const b = sc.sorterBasket;
      if (b) {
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
        const coming = this.basketComes && so.basket === 'tray' && this.comeT < CATCH.SWING[1];
        if (this.propsRoot) this.propsRoot.userData.catching = coming && this.comeT < CATCH.SWING[0] + 0.3;
        if (so.basket === 'loop' || so.basket === 'down' || practice) {
          along(route, practice ? so.practice : so.t, b.position);
        } else if (sent) {
          const out = s.won ? PAST_DOOR.ahead * smooth(0, 0.9, this.endT) : 0;
          b.position.set(lerp(b.position.x, PAST_DOOR.x + out, k(5)), lerp(b.position.y, PAST_DOOR.y, k(9)), lerp(b.position.z, PAST_DOOR.z, k(5)));
        } else if (coming) caught(this.comeT, tray, b.position);
        else b.position.copy(tray);
      }
    }

    const F = L.ferry;
    if (!F) return;
    const f = s.ferry;
    if (sc.raft) sc.raft.position.x = f.raftX;
    if (sc.raftWinder && f.riding && s.river.stop !== 'wait') sc.raftWinder.rotation.z -= 0.2 * f.riding;
    if (sc.raftRails) sc.raftRails.visible = f.riding !== 0;
    if (sc.ferryGate) sc.ferryGate.position.y = F.gate.bottom - f.gate * (F.gate.top - F.gate.bottom - 0.05);
    if (sc.ferryBasket) {
      const b = sc.ferryBasket;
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
        if (this.basketComes && f.basket === 'bank' && this.enterT >= 0) {
          const u = Math.min(1, this.enterT / (ENTER.SECONDS + ENTER.VEIL - 0.1));
          b.position.x = lerp(F.basketAt.x - 1.25, F.basketAt.x, smooth(0, 1, u));
          b.position.y += 0.07 * Math.abs(Math.sin(2 * Math.PI * u));
        }
      }
    }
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

  /**
   * Level 8 ending (H01 §11 08, option B): under the quilt the cart and the raft pass; under the veil
   * the level-8 set gives way to the front (level 1's bridge, the actor on the left bank, the child
   * walking out to clip the window corner, the yarn-ball mouse). The front stays behind the win card
   * until the player stays to look around (roaming) or restarts.
   */
  private animateFlipEnding(game: Game): void {
    const FE = this.level.flipEnding;
    const h = this.scenery.flipEnding;
    this.ending.veil = 0;
    this.ending.caption = '';
    if (!FE || !h) return;
    const s = game.state;
    const t = this.endT;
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

    if (!on || this.endingDone) return;
    this.ending.veil = smooth(FLIP.VEIL_IN[0], FLIP.VEIL_IN[1], t) * (1 - smooth(FLIP.VEIL_OUT[0], FLIP.VEIL_OUT[1], t));
    this.ending.caption =
      t > 0.3 && t < FLIP.VEIL_IN[0] ? FE.captions.under : t > FLIP.CHILD[0] && t < FLIP.CLIP ? FE.captions.front : t >= FLIP.CLIP ? FE.captions.clip : '';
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

  /** Skip the ending sweep (any key or click). */
  skipEnding(): void {
    if (this.endT >= 0) {
      this.endT = this.endingSeconds;
      this.endingSkipped = true;
    }
  }


  /** Level 4: the cart rolls along the rear lane once; then the basket rises to the dock. */
  private animateDelivery(game: Game): void {
    const D = this.level.delivery;
    const { cart, basket } = this.scenery;
    if (!D || !cart || !basket) return;
    const s = game.state;
    const T = D.track;
    // Ease in and out so the run reads as a wind-up toy setting off and stopping.
    const e = s.cart * s.cart * (3 - 2 * s.cart);
    const x = lerp(T.fromX, T.toX, e);
    // Before setting off: a small idle rock once the station lamp is lit (it is waiting).
    const lamp = this.level.toggles?.find((t) => t.visual === 'lamp');
    const waiting = !s.cartStarted && !!lamp && s.toggles[lamp.id];
    cart.position.x = x;
    cart.rotation.z = waiting ? Math.sin(s.time * 6) * 0.03 : 0;
    basket.position.x = x;
    basket.position.y = lerp(D.basket.fromY, D.basket.toY, s.basket * s.basket * (3 - 2 * s.basket));
    basket.visible = !s.won;
  }

  /** Level 3 on: sheet rolls up, guardrail and pad fold down, template is taken, the seat's cloth pulls flat. */
  private animateToggles(game: Game, dt: number): void {
    const s = game.state;
    for (const t of this.level.toggles ?? []) {
      const parts = this.scenery.toggles[t.id];
      if (!parts) continue;
      const a = s.toggleAnim[t.id] ?? 0;
      const { main, extra } = parts;
      switch (t.visual) {
        case 'sheet':
          main.scale.y = Math.max(0.05, 1 - a);
          main.visible = main.scale.y > 0.06;
          if (extra) extra.visible = a > 0.3;
          break;
        case 'pad':
          // Swing to the right until flat on the floor.
          main.rotation.z = (-Math.PI / 2) * a;
          break;
        case 'ladder':
          main.scale.y = lerp(0.13, 1, a);
          break;
        case 'door':
          // Swings into the alley; the bar behind it turns up first.
          main.rotation.y = 1.75 * a;
          if (extra) extra.rotation.z = -1.35 * a;
          break;
        case 'pickup':
          main.visible = !s.toggles[t.id];
          main.position.y = t.spot.y + 0.12 + Math.sin(s.time * 3) * 0.03;
          main.rotation.y = s.time * 1.2;
          break;
        case 'board':
          main.rotation.x = lerp(-0.08, Math.PI / 2, a);
          if (extra) extra.visible = !s.toggles[t.id];
          break;
        case 'lamp': {
          const m = (extra as THREE.Mesh).material as THREE.MeshStandardMaterial;
          m.emissiveIntensity = s.toggles[t.id] ? 1.2 + Math.sin(s.time * 3) * 0.2 : 0.05;
          break;
        }
        case 'ticket':
          main.rotation.y = Math.PI * a;
          break;
        case 'pocket':
          // Rides on the cloth's free end; only there to see while the cloth hangs down.
          main.visible = s.anchor === 'hang' && game.settled && !s.toggles[t.id];
          main.position.set(s.end.x, s.end.y, 0);
          if (extra) extra.rotation.y = s.time * 3;
          break;
        case 'curio': {
          // 探索 find: gone once taken; the glint shows only while it can be taken.
          const ready = (!t.needs || !!s.toggles[t.needs]) && toggleReady(game, t);
          main.visible = !s.toggles[t.id] && (ready || !t.look?.appears);
          if (t.layer && this.back?.hidden) main.visible &&= this.back.depth(game) > 0;
          if (extra) {
            extra.visible = ready;
            extra.rotation.y = s.time * 3;
            extra.position.y = (t.look?.glintY ?? 0.28) + Math.sin(s.time * 3) * 0.03;
          }
          break;
        }
        case 'lever':
          main.rotation.z = 0.35 - 0.7 * a;
          break;
        case 'sendBasket': {
          // Slides down the cloth, then hops off its front edge onto the vat floor, clear of the ramp.
          const down = s.toggles[t.id];
          this.sendSeen ||= !down;
          this.sendT = down ? this.sendT + dt : 0;
          const x = lerp(t.spot.x, 1, smooth(0, 1.1, this.sendT));
          const hop = smooth(1.1, 1.55, this.sendT);
          const on = heightAtX(game.shape, x) ?? t.spot.y;
          main.position.set(x, lerp(on, this.level.eyelets.lower.y - 0.08, hop) + 0.12 * Math.sin(Math.PI * hop), lerp(-0.15, 0.62, hop));
          main.visible = this.sendSeen;
          break;
        }
        case 'rubbing': {
          // Out while the raft waits mid-river (or once rubbed), back in otherwise. Level 8: out once
          // enough body-line stages are done (the joined window).
          const out =
            s.toggles[t.id] ||
            (t.needsStage !== undefined
              ? s.stage >= t.needsStage
              : s.reel.teeth === t.readyAtTooth && Math.abs(s.reel.anim - s.reel.teeth) < 1e-3);
          main.scale.y = lerp(main.scale.y, out ? 1 : 0.05, 0.15);
          if (extra) extra.visible = !!s.toggles[t.id];
          break;
        }
        case 'seat': {
          // Drooping over the neighbour's window → pulled flat and slid along the line.
          const art = t.art!;
          const cx = (art.minX + art.maxX) / 2;
          main.position.x = cx + a * 1.0;
          main.rotation.z = 0.22 * (1 - a);
          main.scale.y = 1 - 0.25 * a;
          if (extra) extra.visible = !!s.toggles[t.id];
          break;
        }
      }
    }
  }

  /** World point → CSS pixel position inside the canvas. */
  project(x: number, y: number, z = 0): { x: number; y: number } {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  eyeletScreen(which: 'upper' | 'lower') {
    const o = which === 'upper' ? this.scenery.upperEyelet : this.scenery.lowerEyelet;
    return this.project(o.position.x, o.position.y, o.position.z);
  }

  /** Where a CSS pixel position meets the play plane (Z = 0), in world units. */
  worldAt(px: number, py: number, z = 0): { x: number; y: number } | null {
    const ndc = new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -z), hit)
      ? { x: hit.x, y: hit.y }
      : null;
  }

  /** Which eyelet (if any) is under a CSS pixel position. */
  pick(px: number, py: number): 'upper' | 'lower' | null {
    if (this.level.noBridge) return null;
    const ndc = new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([this.hitUpper, this.hitLower]);
    if (!hits.length) return null;
    return hits[0].object === this.hitUpper ? 'upper' : 'lower';
  }
}

