import * as THREE from 'three';
import { lerp } from '../game/cloth';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import { type LoadedAssets, fitToHeight } from './assets';
import { ClothMesh } from './clothMesh';
import { type ActorHandles, type SceneryHandles, buildActor, buildScenery } from './placeholders';

const HALF_WIDTH = 6.7;
const LOOK_AT = new THREE.Vector3(0, 1.75, 0);
const TILT = 0.24;
const OBLIQUE_YAW = -0.42;
const CLOSEUP_ZOOM = 5.5;

export class GameView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  private readonly scenery: SceneryHandles;
  private readonly actor: ActorHandles;
  private readonly cloth: ClothMesh;
  private readonly thread: THREE.Line;
  private readonly threadPos = new Float32Array(6);
  private readonly raycaster = new THREE.Raycaster();
  private readonly hitUpper: THREE.Mesh;
  private readonly hitLower: THREE.Mesh;
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Record<string, THREE.AnimationAction> = {};
  private currentAction = '';
  private yaw = 0;
  oblique = false;
  /** Art-check mode: camera follows the actor at high zoom (URL ?closeup). */
  closeup = false;
  private readonly lookAt = LOOK_AT.clone();
  private zoom = 1;
  private width = 1;
  private height = 1;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly level: LevelData,
    assets: LoadedAssets,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.background = new THREE.Color('#1a2240');

    // Warm key light from the upper left, cool fill: soft handmade-diorama lighting.
    this.scene.add(new THREE.HemisphereLight('#c9d4ff', '#3a2a40', 1.1));
    const key = new THREE.DirectionalLight('#ffe6bf', 2.4);
    key.position.set(-5, 9, 7);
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
    const rim = new THREE.DirectionalLight('#8fb0ff', 0.6);
    rim.position.set(6, 4, -5);
    this.scene.add(rim);

    this.scenery = buildScenery(level);
    this.scene.add(this.scenery.root);

    if (assets.scene) {
      const keep = new Set<THREE.Object3D>(this.scenery.props);
      for (const child of this.scenery.root.children) if (!keep.has(child)) child.visible = false;
      assets.scene.scene.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
      });
      this.scene.add(assets.scene.scene);
    }

    this.actor = buildActor();
    if (assets.character) {
      const model = assets.character.scene;
      fitToHeight(model, this.actor.height);
      this.actor.body.clear();
      this.actor.footL.visible = this.actor.footR.visible = false;
      this.actor.body.add(model);
      if (assets.character.animations.length) {
        this.mixer = new THREE.AnimationMixer(model);
        for (const clip of assets.character.animations) this.actions[clip.name.toLowerCase()] = this.mixer.clipAction(clip);
      }
    }
    this.scene.add(this.actor.root);

    this.cloth = new ClothMesh(level.cloth.width, level.cloth.thickness);
    if (assets.clothTexture) this.cloth.setTexture(assets.clothTexture);
    this.scene.add(this.cloth.mesh, this.cloth.seam);

    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.threadPos, 3));
    this.thread = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: '#f6e3b8' }));
    this.thread.frustumCulled = false;
    this.scene.add(this.thread);

    // Generous invisible click targets around the eyelets.
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitUpper = new THREE.Mesh(new THREE.SphereGeometry(0.32), hitMat);
    this.hitUpper.position.copy(this.scenery.upperEyelet.position);
    this.hitLower = new THREE.Mesh(new THREE.SphereGeometry(0.32), hitMat);
    this.hitLower.position.copy(this.scenery.lowerEyelet.position);
    this.scene.add(this.hitUpper, this.hitLower);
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
    const d = 20;
    const at = this.lookAt;
    this.camera.position.set(
      at.x + Math.sin(this.yaw) * Math.cos(TILT) * d,
      at.y + Math.sin(TILT) * d,
      at.z + Math.cos(this.yaw) * Math.cos(TILT) * d,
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
    const target = this.closeup ? new THREE.Vector3(p.x, p.y + 0.45, 0) : LOOK_AT;
    this.lookAt.lerp(target, dt ? k(8) : 1);
    this.zoom = lerp(this.zoom, this.closeup ? CLOSEUP_ZOOM : 1, dt ? k(6) : 1);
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
    if (L.cover) sc.flapPivot.rotation.x = L.cover.openAngle * s.flap;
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
    this.animateToggles(game);
    this.animateDelivery(game);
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
      sc.doorBar.position.x = sc.doorBar.userData.baseX - open * 0.6;
    }
    if (sc.sample) sc.sample.visible = !s.sample;
    const eye = this.scenery.lowerEyelet as THREE.Mesh;
    (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = game.lowerOpen
      ? 1 + Math.sin(s.time * 4) * 0.6
      : 0.3;

    // Actor.
    const a = this.actor;
    const moving = Math.min(1, Math.abs(p.vx) / 2) * (p.grounded ? 1 : 0.2);
    a.root.position.set(p.x, p.y, 0);
    a.root.rotation.y = lerp(a.root.rotation.y, p.facing * 0.6, k(10));
    a.body.position.y = Math.abs(Math.sin(p.walk)) * 0.03 * moving;
    // Lean back while pulling the thread taut, feet planted.
    a.body.rotation.x = -p.lean * 0.3;
    const swing = Math.sin(p.walk) * moving;
    for (const [foot, dir] of [[a.footL, 1], [a.footR, -1]] as const) {
      const base = foot.userData.base as THREE.Vector3;
      const st = swing * dir;
      foot.position.set(base.x, base.y + Math.max(0, st) * 0.05, base.z + st * 0.08);
    }
    a.armL.rotation.x = -swing * 0.5;
    a.armR.rotation.x = swing * 0.5 + p.lean * 0.8;
    if (this.mixer) {
      const want = p.lean > 0.1 && this.actions.pull ? 'pull' : moving > 0.2 && this.actions.walk ? 'walk' : 'idle';
      if (want !== this.currentAction && this.actions[want]) {
        this.actions[this.currentAction]?.fadeOut(0.2);
        this.actions[want].reset().fadeIn(0.2).play();
        this.currentAction = want;
      }
      this.mixer.update(dt);
    }

    this.renderer.render(this.scene, this.camera);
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
  private animateToggles(game: Game): void {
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
  worldAt(px: number, py: number): { x: number; y: number } | null {
    const ndc = new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hit)
      ? { x: hit.x, y: hit.y }
      : null;
  }

  /** Which eyelet (if any) is under a CSS pixel position. */
  pick(px: number, py: number): 'upper' | 'lower' | null {
    const ndc = new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([this.hitUpper, this.hitLower]);
    if (!hits.length) return null;
    return hits[0].object === this.hitUpper ? 'upper' : 'lower';
  }
}
