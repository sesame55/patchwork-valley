import { loadModel } from './models';
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { BackLayer, LevelData } from '../level/types';

/**
 * The 2.5D back layer in the scene (H01 §18.13), greybox: a small room behind the play plane, how
 * deep the actor is (0 front … 1 back), and fading whatever in front would hide them there.
 * Reads the game only. Codex's model replaces the room through the node `back_room` (H01 §18.13),
 * or level 4's lane through `back_lane` once `BackLayer.model` names its file (H05 §13).
 */
const std = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Opacity of foreground things over the back room once you are fully inside. */
export const BACK_FADE = 0.025;

function buildRoom(B: BackLayer): THREE.Group {
  const g = new THREE.Group();
  g.name = 'back_room';
  const { minX, maxX, height } = B.room;
  const w = maxX - minX;
  const cx = (minX + maxX) / 2;
  const y = B.portal.y;
  const z = B.z;
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.7), std('#9b6b43'));
  floor.position.set(cx, y - 0.04, z);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, height, 0.06), std('#6e5a7a'));
  wall.position.set(cx, y + height / 2, z - 0.36);
  // Stitched seam along the wall, the same dashed line the rest of the city uses.
  const seam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.02, 0.01), std('#e8d3a6'));
  seam.position.set(cx, y + height - 0.12, z - 0.32);
  const sides = [minX, maxX].map((x) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, height, 0.7), std('#5d4b68'));
    m.position.set(x, y + height / 2, z);
    return m;
  });
  // The bench the tape lies on, and a shelf with spools.
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.35), std('#8a5a33'));
  bench.position.set(minX + 0.8, y + 0.42, z - 0.12);
  for (const dx of [-0.38, 0.38]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.05), std('#6b4426'));
    leg.position.set(minX + 0.8 + dx, y + 0.21, z - 0.12);
    g.add(leg);
  }
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.18), std('#8a5a33'));
  shelf.position.set(minX + 1.8, y + 1.0, z - 0.25);
  ['#c23b30', '#e2c27a', '#3f7a6a'].forEach((c, i) => {
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 12), std(c));
    spool.position.set(minX + 1.55 + i * 0.22, y + 1.08, z - 0.25);
    g.add(spool);
  });
  // A small lamp over the bench, so the room reads lit (warm emissive, no extra light).
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffcf79', emissiveIntensity: 0.9 }),
  );
  lamp.position.set(minX + 0.8, y + 1.2, z - 0.05);
  // The curtain you came through: a framed gap at the portal.
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 24, Math.PI), std('#b98a52'));
  frame.position.set(B.portal.x, y + 0.6, z + 0.34);
  g.add(floor, wall, seam, ...sides, bench, shelf, lamp, frame);
  return g;
}

/**
 * Level 4's lane (H05 §13), greybox: a plank walk along the cart track, a few lamp posts between it and
 * the track (the space under the station is dark), and the arch you came through. No back wall: the
 * track and the cart stay in sight behind it.
 */
function buildLane(B: BackLayer): THREE.Group {
  const g = new THREE.Group();
  g.name = 'back_lane';
  const { minX, maxX } = B.room;
  const y = B.portal.y;
  const z = B.z;
  const plank = std('#a3774c');
  const seam = std('#6b4a2e');
  const walk = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, 0.04, 0.42), plank);
  walk.position.set((minX + maxX) / 2, y - 0.01, z);
  g.add(walk);
  // Board seams across the walk, so it reads as planks laid one by one.
  for (let x = minX + 0.3; x < maxX - 0.1; x += 0.3) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.045, 0.42), seam);
    s.position.set(x, y - 0.005, z);
    g.add(s);
  }
  // Lamp posts on the track side, every ~2: warm emissive heads, no extra light.
  const head = new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffcf79', emissiveIntensity: 0.9 });
  for (let x = minX + 0.5; x < maxX; x += 2.1) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.9, 8), std('#6b4426'));
    post.position.set(x, y + 0.45, z - 0.24);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), head);
    lamp.position.set(x, y + 0.93, z - 0.24);
    g.add(post, lamp);
  }
  // The way in: a framed gap at the portal, between the front floor and the walk.
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 24, Math.PI), std('#b98a52'));
  frame.position.set(B.portal.x, y + 0.6, z + 0.3);
  g.add(frame);
  return g;
}

/** Its model: named in the level data, or level 2's workroom. A lane keeps its greybox until named (H05 §13). */
export function backLayerFile({ backLayer: B }: LevelData): string | undefined {
  const file = B && (B.model ?? (B.kind === 'lane' ? undefined : 'shop_back.glb'));
  return file && `models/${file}`;
}

interface Faded {
  mesh: THREE.Mesh;
  own: THREE.Material | THREE.Material[];
  faded: THREE.Material | THREE.Material[];
}

export class BackLayerView {
  readonly root: THREE.Group;
  private faded: Faded[] | null = null;
  private shown = 0;
  private readonly B: BackLayer;

  constructor(level: LevelData, onRoom: (room: THREE.Object3D) => void) {
    const B = (this.B = level.backLayer!);
    const lane = B.kind === 'lane';
    this.root = lane ? buildLane(B) : buildRoom(B);
    const file = backLayerFile(level);
    if (!file) return;
    void loadModel(file).then(gltf => {
      const room = gltf?.scene.getObjectByName(lane ? 'back_lane' : 'back_room');
      if (!room) return;
      room.position.set((B.room.minX + B.room.maxX) / 2, B.portal.y, B.z);
      room.traverse(o => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
      this.root.clear();
      this.root.name = 'room_mount';
      this.root.add(room);
      onRoom(room);
    });
  }

  /** How far into the back the actor is: 0 front, 1 back, eased while stepping. */
  depth(game: Game): number {
    const s = game.state;
    const m = s.layerMove;
    if (m) return smooth(m.to === 1 ? m.t : 1 - m.t);
    return s.layer ? 1 : 0;
  }

  /** The actor's z for that depth. */
  z(game: Game): number {
    return this.depth(game) * this.B.z;
  }

  /**
   * Fade the things in front of the room (H01 §18.13): any mesh nearer the camera than the room that
   * covers its floor-to-ceiling area. Found once, the first time you step in; their materials are
   * swapped for see-through copies only while faded, so the front looks the same afterwards.
   */
  fade(scene: THREE.Scene, keep: THREE.Object3D[], depth: number): void {
    if (depth <= 0 && this.shown <= 0) return;
    if (!this.faded) this.faded = this.findOccluders(scene, keep);
    this.shown = depth;
    const opacity = 1 - (1 - BACK_FADE) * depth;
    for (const f of this.faded) {
      const on = depth > 0.001;
      f.mesh.material = on ? f.faded : f.own;
      if (on) for (const m of Array.isArray(f.faded) ? f.faded : [f.faded]) m.opacity = opacity * (m.userData.baseOpacity ?? 1);
    }
  }

  private findOccluders(scene: THREE.Scene, keep: THREE.Object3D[]): Faded[] {
    const skip = new Set<THREE.Object3D>();
    for (const k of [this.root, ...keep]) k.traverse((o) => skip.add(o));
    const { minX, maxX, height } = this.B.room;
    const y0 = this.B.portal.y + 0.05;
    const area = new THREE.Box3(new THREE.Vector3(minX - 0.2, y0, -Infinity), new THREE.Vector3(maxX + 0.2, y0 + height + 0.3, Infinity));
    const box = new THREE.Box3();
    const out: Faded[] = [];
    scene.updateMatrixWorld();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || skip.has(o) || !o.visible) return;
      box.setFromObject(mesh);
      if (box.isEmpty() || box.max.z < this.B.z - 0.31 || !box.intersectsBox(area)) return;
      // A lane has no back wall: the track, cart and rack behind it (or level with it) stay solid.
      if (this.B.kind === 'lane' && box.max.z < this.B.z + 0.35) return;
      const copy = (m: THREE.Material) => {
        const c = m.clone();
        // clone() leaves these behind; without them the weave (render/look.ts) would blink off.
        c.onBeforeCompile = m.onBeforeCompile;
        c.customProgramCacheKey = m.customProgramCacheKey;
        c.userData.baseOpacity = m.transparent ? m.opacity : 1;
        c.transparent = true;
        c.depthWrite = false;
        return c;
      };
      const own = mesh.material;
      out.push({ mesh, own, faded: Array.isArray(own) ? own.map(copy) : copy(own) });
    });
    return out;
  }
}
