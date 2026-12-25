import { startJob } from './work17';
import { makeQuiltFold } from './quiltFold';
import { attachFinale } from './finale';
import * as THREE from 'three';
import { heightAtX, lerp, pointAt } from '../game/cloth';
import type { Game } from '../game/game';
import { loadProgress, yarnPieces } from '../game/progress';
import { WAIST, lineLength, linePoints, lineSnag, toggleReady } from '../game/reel';
import type { LevelData } from '../level/types';
import { type LoadedAssets, fitToHeight, propsCritter, setShadows } from './assets';
import { FestivalView } from './festival';
import { RiverView } from './river';
import { PadMark } from './padMark';
import { StrayView } from './stray';
import { CATCH, LastBasket, PAST_DOOR, along, caught, sorterRoute } from './basketTrail';
import { LetterBasket, LetterChange } from './letters';
import { LookView, type Look } from './look';
import { ResidentsView } from './residents';
import { BackLayerView } from './backLayer';
import { ClothMesh } from './clothMesh';
import { HIDDEN_LAYER, ModelBinding, hidePlaceholders } from './modelBinding';
import { type ActorHandles, type SceneryHandles, buildActor, buildScenery } from './placeholders';

const HALF_WIDTH = 6.7;
/** Character clips that play once over the loops (H01 §15.11 H). */
const ONE_SHOTS = ['pick_thread', 'wrap_post', 'rewind', 'pet', 'land', 'pull_tooth'];
/** 線團鼠: seconds of joy before it starts following, and its catch-up speed (actor walks ~2). */
const FOLLOW_DELAY = 1.2;
const FOLLOW_SPEED = 2.6;
/** Yarn ball size for n pieces found (0 → 0.8 … 8 → 1.6 of the model's own size). */
const yarnScale = (n: number) => 0.8 + 0.1 * n;
/** Body line drawing in to the waist after X (the rewind clip is 1 s; the line goes first). */
const REWIND_SECONDS = 0.5;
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
/** Jump / landing: squash-and-stretch length and the dust puffs at the feet. */
const SQUASH_SECONDS = 0.2;
const PUFFS = 8;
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
const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const ENDING_ZOOM = 1.45;

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  private readonly scenery: SceneryHandles;
  private readonly actor: ActorHandles;
  private readonly cloth: ClothMesh;
  private readonly thread: THREE.Line;
  /** 身線: red line handle → waist (sags with slack), and the white ring near the end of its length. */
  private readonly bodyLine: THREE.Line;
  private readonly bodyPos = new Float32Array(16 * 3);
  /** Last hooked frame's line, wound in toward the waist after X (rewindT counts down). */
  private readonly rewindFrom = new Float32Array(16 * 3);
  private rewindT = 0;
  /**
   * 拉一齒 (E): a short pulse per tooth pulled in, so the pull reads as force down the line (H01 §16
   * item 12): tugE 0→1→0 over the tooth; the line goes taut and hums, the actor braces back a step,
   * the spool winds in a little, the handle jerks toward the actor and a "喀" ring pops at it.
   */
  private tugT = 0;
  private tugDur = 0.3;
  private tugE = 0;
  private tugMag = 0;
  private tugBack = 0;
  private readonly tugSpark = new THREE.Mesh(
    new THREE.RingGeometry(0.05, 0.085, 24),
    new THREE.MeshBasicMaterial({ color: '#ffe08a', transparent: true, depthWrite: false }),
  );
  private tugHandle?: { node: THREE.Object3D; base: THREE.Vector3 };
  /** 'reel': a tooth of the body line; 'cloth': E tightening the stitched cloth (bridge or ramp). */
  private tugKind: 'reel' | 'cloth' = 'reel';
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
  /** Jump / landing feedback: last frame's footing and fall speed, the squash pulse, the dust. */
  private wasGrounded = true;
  private fallVy = 0;
  private squash = { t: 1, kind: 'land' as 'land' | 'jump', k: 0 };
  private actorScale?: THREE.Vector3;
  private readonly puffs: { mesh: THREE.Mesh; vx: number; vy: number; life: number }[] = [];
  private tugTension = -1;
  /**
   * Cloth tightening: the stitching thread, shown only while E pulls it — from the actor's hand to
   * the cloth root, along the cloth's edge to the eyelet — so the bridge rises on a visible thread.
   */
  private readonly tensionPos = new THREE.BufferAttribute(new Float32Array(24 * 3), 3);
  private readonly tensionLine = new THREE.Line(
    new THREE.BufferGeometry().setAttribute('position', this.tensionPos),
    new THREE.LineBasicMaterial({ color: '#c0392b', transparent: true, depthWrite: false }),
  );
  private readonly bodyRing: THREE.Mesh;
  /** Level 6: red dot where the line scrapes a block (缸沿). */
  private readonly snagMark: THREE.Mesh;
  private readonly threadPos = new Float32Array(6);
  private readonly raycaster = new THREE.Raycaster();
  private readonly hitUpper: THREE.Mesh;
  private readonly hitLower: THREE.Mesh;
  private mixer: THREE.AnimationMixer | null = null;
  /** Character GLB's line exit point (H01 §10); null on the placeholder actor. */
  private threadSocket: THREE.Object3D | null = null;
  private readonly socketPos = new THREE.Vector3();
  /** Levels 2–4: Codex's mechanism models following the placeholder parts. */
  private propsRoot?: THREE.Object3D;
  private readonly job17?: ReturnType<typeof startJob>;
  private patcherMixer?: THREE.AnimationMixer;
  /** Levels 5–6 props: handle_tug (0.45 s, reel_handle only) played once per tooth pulled (H01 §15.11 I). */
  private propsMixer?: THREE.AnimationMixer;
  private handleTug?: THREE.AnimationAction;
  private tugTeeth = 0;
  private patcherActions = new Map<string, THREE.AnimationAction>();
  /** Exploration critter model (threadtail): its own mixer, clips idle / hop / happy on its children. */
  private critterMixer?: THREE.AnimationMixer;
  private critterActions = new Map<string, THREE.AnimationAction>();
  private critterClip = '';
  /** 線團鼠: red thread left on the ground while it runs (wound back once befriended). */
  private critterTrail?: THREE.Line;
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
  private patcherMotion = '';
  private lowRim?: THREE.MeshStandardMaterial;
  private binding: ModelBinding | null = null;
  private actions: Record<string, THREE.AnimationAction> = {};
  /** Looping clips playing now (one, or walk_legs + feed_upper while feeding on the move). */
  private pose: string[] = [];
  /** One-shot clip playing over the loops (pick_thread, wrap_post, rewind, pet), or ''. */
  private oneShot = '';
  /** Character GLB's thread_amount track (H01 §15.11 H): scrubbed by line length, never switched. */
  private threadAmount: THREE.AnimationAction | null = null;
  private amount = 0;
  /** Character GLB's grip on the left glove: the line runs through it while hooked. */
  private threadGrip: THREE.Object3D | null = null;
  private readonly gripPos = new THREE.Vector3();
  /** Previous frame's state, for one-shot edges and feeding (line paying out). */
  private was = { hooked: false, wrapped: false, found: false, len: 0, feed: 0 };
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
  /** Shared 線團鼠 model placed by hand each frame (levels whose props have no critter). */
  private companionRoot?: THREE.Object3D;
  /** Level 8 ending: toggle parts hidden while the front side shows (restored afterwards). */
  private flipHidden: (THREE.Object3D | null)[] = [];
  /** Level 8 ending overlay for the HUD: cloth veil opacity and the caption line. */
  ending = { veil: 0, caption: '' };
  private signFilled = false;
  private signFilledAfterWin = false;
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
      if (patcher) {
        this.patcherMixer = new THREE.AnimationMixer(patcher);
        for (const clip of assets.props.animations) {
          this.patcherActions.set(clip.name, this.patcherMixer.clipAction(clip));
        }
      }
      const tug = assets.props.animations.find((c) => c.name === 'handle_tug');
      if (tug && props.getObjectByName('reel_handle')) {
        // Its own mixer on the props root, so it never touches reel_wheel / reel_pawl (bound below).
        this.propsMixer = new THREE.AnimationMixer(props);
        this.handleTug = this.propsMixer.clipAction(tug);
        this.handleTug.setLoop(THREE.LoopOnce, 1);
      }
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
      // The critter model replaces the whole placeholder mouse, its white tail line included
      // (hidePlaceholders keeps lines inside props for the shared pull cords).
      const critter = propsCritter(props);
      if (critter && this.scenery.critter) this.setupCritterModel(critter, assets.props.animations);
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

    this.actor = buildActor();
    if (assets.character) {
      const model = assets.character.scene;
      fitToHeight(model, this.actor.height);
      this.actor.body.clear();
      this.actor.footL.visible = this.actor.footR.visible = false;
      this.actor.body.add(model);
      this.threadSocket = model.getObjectByName('thread_socket') ?? null;
      this.threadGrip = model.getObjectByName('thread_grip') ?? null;
      if (assets.character.animations.length) this.setupCharacterClips(model, assets.character.animations);
    }
    this.scene.add(this.actor.root);

    this.cloth = new ClothMesh(level.cloth.width, level.cloth.thickness, level.id === 'old-sheet-valley' || level.id === 'patch-shop');
    // It bends every frame: threads fixed in the world would slide across it.
    this.cloth.mesh.userData.ownFinish = true;
    if (assets.clothTexture) this.cloth.setTexture(assets.clothTexture);
    if (!level.noBridge) this.scene.add(this.cloth.mesh, this.cloth.seam);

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
    this.scene.add(this.bodyLine, this.bodyRing, this.snagMark);
    this.tugSpark.visible = false;
    this.scene.add(this.tugSpark);
    this.tensionLine.visible = false;
    this.tensionLine.frustumCulled = false;
    this.scene.add(this.tensionLine);
    for (let i = 0; i < PUFFS; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#efe1c2', transparent: true, depthWrite: false }),
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.puffs.push({ mesh, vx: 0, vy: 0, life: 0 });
    }
    // Levels 2–8: the shared 線團鼠 (manifest `companion`) when the props carry none. It follows the
    // placeholder's position and turn each frame (animateCritter), not through the props binding.
    if (assets.companion && this.scenery.critter && !this.critterMixer) {
      const model = assets.companion.scene;
      setShadows(model);
      this.scene.add(model);
      this.companionRoot = model;
      this.setupCritterModel(model.getObjectByName('critter') ?? model, assets.companion.animations);
    }
    if (level.critter) {
      // Visited spots + the critter; dashed and darker than the body line so the two never read alike.
      const n = level.critter.spots.length + 1;
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      this.critterTrail = new THREE.Line(tg, new THREE.LineDashedMaterial({ color: '#a8352a', dashSize: 0.09, gapSize: 0.06 }));
      this.critterTrail.frustumCulled = false;
      this.critterTrail.visible = false;
      this.scene.add(this.critterTrail);
      if (!this.yarnPack) this.yarnPack = this.scenery.critter?.getObjectByName('yarn_ball') ?? undefined;
    }

    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.threadPos, 3));
    this.thread = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: '#f6e3b8' }));
    this.thread.frustumCulled = false;
    this.scene.add(this.thread);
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

    // Thread cast from the actor to the cloth end while re-stitching.
    const casting = s.anchor !== 'hang' && s.transition < 1;
    this.thread.visible = casting;
    if (casting) {
      this.threadPos.set([p.x, p.y + 0.4, 0.1, s.end.x, s.end.y, 0.05]);
      this.thread.geometry.attributes.position.needsUpdate = true;
    }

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
    this.animateCritter(game, dt);
    this.animatePatcher(game, dt);
    this.residents.update(game, dt);
    this.letterBasket.update(game, dt);
    this.letterChange.update(game, dt);
    this.updateHandleTug(game, dt);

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
    const a = this.actor;
    this.updateTug(game, dt);
    this.updatePassage(game, dt);
    const passing = this.exitWalk !== 0 || this.enterX !== 0;
    // On a two-way ladder they face it, back to the camera, like stepping into the depth.
    const stepping = s.layerMove ?? (s.climb?.straight ? { to: 1 } : null);
    const moving = passing || stepping ? 1 : Math.min(1, Math.abs(p.vx) / 2) * (p.grounded ? 1 : 0.2);
    a.root.position.set(p.x + this.tugBack + this.exitWalk + this.enterX, p.y, this.back ? this.back.z(game) : 0);
    const facing = this.exitWalk ? this.exitDir : this.enterX ? this.enterDir : p.facing;
    // Stepping in: turn to walk into the depth (back to the camera); stepping out: face the camera.
    const yaw = stepping ? (stepping.to === 1 ? Math.PI * Math.sign(facing || 1) : 0) : facing * 0.6;
    a.root.rotation.y = lerp(a.root.rotation.y, yaw, k(10));
    this.updateLanding(game, dt);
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
      this.animateCharacter(game, moving, dt);
      // Pet: face the critter while the one-shot plays.
      const cm = this.scenery.critter;
      if (this.oneShot === 'pet' && cm) a.root.rotation.y = lerp(a.root.rotation.y, (cm.position.x >= p.x ? 1 : -1) * 0.6, k(10));
      this.mixer.update(dt);
    }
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
    // After the actor pose is final, so the body line leaves from this frame's socket.
    this.finale?.(game, this.endT);
    this.job17?.(game, dt);
    this.drawBodyLine(game, dt);
    this.drawTensionLine(game);

    if (this.focusRing.visible) {
      const pulse = 0.5 + 0.5 * Math.sin(s.uiTime * 3.2);
      (this.focusRing.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.25 * pulse;
      this.focusRing.scale.set(1 + 0.05 * pulse, 0.7 + 0.035 * pulse, 1);
    }
    // Fade what stands in front of the back room while the actor is in there.
    // An alley's own people stand behind the walk, so they stay anyway; the front ones fade with the front.
    const keep = [this.actor.root, this.focusRing, ...(BL?.kind === 'alley' || BL?.kind === 'hall' ? [] : [this.residents.root])];
    this.back?.fade(this.scene, keep, depth);
    if (this.look) {
      const lamp = L.toggles?.find((t) => t.visual === 'lamp');
      this.look.update(this.scene, { lampOn: !lamp || !!s.toggles[lamp.id], time: s.uiTime, inside: depth, front: !!this.scenery.flipEnding?.front.visible });
    }
    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Character clips (H01 §15.11 H, batch 3). Loops: idle, walk, pull, feed. One-shots (LoopOnce,
   * reset only on the event's edge, fade back when done or interrupted): pick_thread, wrap_post
   * (reversed to unwrap), rewind, pet. thread_amount is its own paused track, scrubbed each frame.
   * Feeding on the move splits the clips: legs from walk (shoes), upper body from feed (arms, head).
   */
  private setupCharacterClips(model: THREE.Object3D, clips: THREE.AnimationClip[]): void {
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

  private playOneShot(name: string, reverse = false): void {
    const action = this.actions[name];
    if (!action) return;
    if (this.oneShot && this.oneShot !== name) this.actions[this.oneShot]?.fadeOut(0.15);
    action.reset();
    action.timeScale = reverse ? -1 : 1;
    if (reverse) action.time = action.getClip().duration;
    if (name === 'pull_tooth') action.timeScale = action.getClip().duration / this.tugDur;
    action.setEffectiveWeight(1).fadeIn(name === 'land' || name === 'pull_tooth' ? 0.04 : 0.15).play();
    this.oneShot = name;
  }

  /** Picks the loops and starts one-shots on state edges; scrubs thread_amount. Before mixer.update. */
  private animateCharacter(game: Game, moving: number, dt: number): void {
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
      const target = R && r.hooked ? Math.min(1, Math.max(0, len / R.maxLength - 0.12 * this.tugE)) : 0;
      this.amount = r.hooked ? target : lerp(this.amount, 0, 1 - Math.exp(-8 * dt));
      this.threadAmount.time = this.amount * this.threadAmount.getClip().duration;
    }

    was.hooked = r.hooked;
    was.wrapped = r.wrapped;
    was.found = s.critter.found;
    was.len = len;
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
    if (this.threadSocket) {
      this.threadSocket.updateWorldMatrix(true, false);
      const v = this.threadSocket.getWorldPosition(this.socketPos);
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
    if (this.threadGrip) {
      this.threadGrip.updateWorldMatrix(true, false);
      const v = this.threadGrip.getWorldPosition(this.gripPos);
      grip = { x: v.x, y: v.y, z: v.z };
    }
    const end = grip ?? w;
    const len = lineLength(game);
    const slack = Math.max(0, R.maxLength - len);
    // Pulling a tooth: the line snaps taut (no sag) and hums, then eases back.
    const sag = Math.min(0.5, slack * 0.25) * (1 - this.tugE);
    const hum = 0.014 * this.tugE;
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
  private updateTug(game: Game, dt: number): void {
    const R = game.reelDef;
    const s = game.state;
    const r = s.reel;
    const mag = Math.abs(r.teeth);
    if (R && r.hooked && mag > this.tugMag && dt > 0) {
      this.tugKind = 'reel';
      this.tugDur = Math.max(0.25, R.toothSeconds);
      this.tugT = this.tugDur;
      this.playOneShot('pull_tooth');
    }
    // E on a stitched cloth (no body line): the same pulse, pulling the stitching thread.
    const tension = !r.hooked && s.anchor !== 'hang' ? s.tension : -1;
    if (tension >= 0 && this.tugTension >= 0 && tension > this.tugTension + 1e-6 && dt > 0) {
      this.tugKind = 'cloth';
      this.tugDur = 0.35;
      this.tugT = this.tugDur;
      this.playOneShot('pull_tooth');
    }
    this.tugTension = tension;
    this.tugMag = r.hooked ? mag : 0;
    const live = this.tugKind === 'cloth' ? tension >= 0 : r.hooked;
    this.tugT = live ? Math.max(0, this.tugT - dt) : 0;
    const u = this.tugT > 0 ? 1 - this.tugT / this.tugDur : 1;
    this.tugE = this.tugT > 0 ? Math.sin(Math.PI * u) : 0;
    // Brace back a step, away from the line's last fixed point (handle or guide post).
    const cloth = this.tugKind === 'cloth';
    const pts = !cloth && R && r.hooked ? linePoints(game) : [];
    const from = cloth ? this.level.cloth.root : pts.length >= 2 ? pts[pts.length - 2] : null;
    const away = from ? (s.player.x >= from.x ? 1 : -1) : 0;
    this.tugBack = away * 0.1 * this.tugE;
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
    if (this.tugE > 0 && from && node.parent) {
      const w = node.getWorldPosition(new THREE.Vector3());
      w.x += away * 0.05 * this.tugE;
      node.position.copy(node.parent.worldToLocal(w));
    }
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

  /** Jump: a quick stretch; landing after a real fall: a squash and a puff of cloth dust at the feet. */
  private updateLanding(game: Game, dt: number): void {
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

  /** Cloth tightening (E): hand → cloth root → along the cloth → eyelet, fading in and out. */
  private drawTensionLine(game: Game): void {
    const line = this.tensionLine;
    line.visible = this.tugKind === 'cloth' && this.tugT > 0;
    if (!line.visible) return;
    const s = game.state;
    const p = s.player;
    let hand = { x: p.x + this.tugBack, y: p.y + WAIST, z: 0.12 };
    const node = this.threadGrip ?? this.threadSocket;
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

  /** Exploration critter: hops in an arc between spots, faces where it runs, twitches while waiting. */
  private animateCritter(game: Game, dt: number): void {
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
      if (this.critterTrail) this.critterTrail.visible = false;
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
    if (this.critterMixer) {
      const want = c.t < 1 || moving ? 'hop' : c.found && !following ? 'happy' : 'idle';
      if (want !== this.critterClip && this.critterActions.has(want)) {
        this.critterActions.get(this.critterClip)?.fadeOut(0.15);
        this.critterActions.get(want)!.reset().fadeIn(0.15).play();
        this.critterClip = want;
      }
      this.critterMixer.update(dt);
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
    this.animateCritterTrail(game, m);
    this.animateYarn(game, dt);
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
   * it (other levels' props may carry patcher clips); its yarn_pack is scaled by animateYarn.
   */
  private setupCritterModel(critter: THREE.Object3D, clips: THREE.AnimationClip[]): void {
    this.scenery.critter?.traverse((o) => o.layers.set(HIDDEN_LAYER));
    const mixer = new THREE.AnimationMixer(critter);
    for (const clip of clips) {
      const inside = clip.tracks.every((t) => !!critter.getObjectByName(t.name.split('.')[0]));
      if (inside && ['idle', 'hop', 'happy'].includes(clip.name)) this.critterActions.set(clip.name, mixer.clipAction(clip));
    }
    if (this.critterActions.size) this.critterMixer = mixer;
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
  private animateCritterTrail(game: Game, m: THREE.Object3D): void {
    const C = this.level.critter!;
    const line = this.critterTrail;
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
  private sizeEndingYarn(game: Game): void {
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
  private animateYarn(game: Game, dt: number): void {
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
      this.sizeEndingYarn(game);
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
      const a = this.actor;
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

  /** 補丁匠's current world position (they walk), or null. */
  /** Where a resident's speech goes: their own body, or the patcher model they follow. */
  residentPosition(id: string): { x: number; y: number; z: number } | null {
    const r = this.level.residents?.find((x) => x.id === id);
    if (!r) return null;
    if (r.inScene) return r.at;
    return r.follows === 'patcher' ? this.patcherPosition() : this.residents.position(id);
  }

  patcherPosition(): { x: number; y: number; z: number } | null {
    const o = this.scenery.patcher;
    return o ? { x: o.position.x, y: this.level.patcher!.at.y, z: o.position.z } : null;
  }

  /** Skip the ending sweep (any key or click). */
  skipEnding(): void {
    if (this.endT >= 0) {
      this.endT = this.endingSeconds;
      this.endingSkipped = true;
    }
  }

  /** Levels 5–6 handle model: one tug each time a tooth is pulled or eased with the line hooked. */
  private updateHandleTug(game: Game, dt: number): void {
    if (!this.propsMixer || !this.handleTug) return;
    const r = game.state.reel;
    if (r.hooked && r.teeth !== this.tugTeeth) this.handleTug.reset().play();
    this.tugTeeth = r.teeth;
    this.propsMixer.update(dt);
  }

  /** 補丁匠 walks to the rack and leaves a spool; the station sign shows found patches; the trial cart. */
  private animatePatcher(game: Game, dt: number): void {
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
      if (motion !== this.patcherMotion) {
        this.patcherActions.get(this.patcherMotion)?.fadeOut(0.12);
        const action = this.patcherActions.get(motion);
        if (action) {
          if (motion === task && !busy) action.setLoop(THREE.LoopOnce, 1);
          else if (busy && motion === 'sew') action.setLoop(THREE.LoopRepeat, Infinity);
          action.reset().fadeIn(0.12).play();
        }
        this.patcherMotion = motion;
      }
      this.patcherMixer?.update(dt);
      if (sc.patcherSpool) sc.patcherSpool.visible = after && Math.abs(goal - sc.patcher.position.x) < 0.05;
    }
    if (sc.signCells && !this.signFilled) this.fillSign();
    // Progress is written by the HUD after this frame: refill a moment into the ending.
    if (sc.signCells && s.won && !this.signFilledAfterWin && this.endT > 0.3) {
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

