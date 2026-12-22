import { loadModel } from './models';
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { BackLayer, LevelData } from '../level/types';
import { PALETTE, clothMaterial } from './fabric';
import { block, rope } from './sideRoutes';

/**
 * The 2.5D back layer in the scene (H01 §18.13), greybox: a small room behind the play plane, how
 * deep the actor is (0 front … 1 back), and fading whatever in front would hide them there.
 * Reads the game only. Codex's model replaces the room through the node `back_room` (H01 §18.13),
 * or level 4's lane (`back_lane`, H05 §13) and level 3's alley (`back_alley`, H01 §18.49) once
 * `BackLayer.model` names their file.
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

/**
 * Level 3's alley (H01 §18.49), greybox: the backs of the houses behind the lane. The floor follows the
 * layer's own solids (stairs from the rack down to the low path); the wall shows from the front too, so
 * the lane has houses behind it even before anyone finds the way in.
 */
function buildAlley(B: BackLayer): THREE.Group {
  const g = new THREE.Group();
  g.name = 'back_alley';
  const z = B.z;
  const depth = 0.42;
  const base = std('#26324c');
  const top = std('#b99a63');
  for (const b of B.solids) {
    const w = b.maxX - b.minX;
    const x = (b.minX + b.maxX) / 2;
    g.add(block(w, b.top - 0.05 - b.bottom, depth, base, x, (b.top - 0.05 + b.bottom) / 2, z));
    g.add(block(w, 0.05, depth + 0.02, top, x, b.top - 0.025, z));
  }
  // Ground under the houses past both ends.
  for (const [x0, x1, y] of [[-6.6, B.solids[0].minX, B.solids[0].top], [B.solids[B.solids.length - 1].maxX, 6.6, B.portal.y]])
    g.add(block(x1 - x0, y + 1.2, depth - 0.02, base, (x0 + x1) / 2, (y - 1.2) / 2, z));
  const floorAt = (x: number) => B.solids.find((b) => x >= b.minX && x <= b.maxX)?.top ?? B.portal.y;
  const wallZ = z - 0.4;
  const lit = new THREE.MeshStandardMaterial({ color: '#ffe2a0', emissive: '#ffcf79', emissiveIntensity: 0.55 });
  const dark = std('#3d5560');
  const frame = std('#6b4a35');
  // House backs, left to right: x range, eaves height, wall colour, roof colour.
  // The outermost two are past the walkable part: darker, so the lane goes on beyond what you can reach.
  const houses: [number, number, number, string, string, string][] = [
    [-6.6, -4.0, 3.25, '#4a6068', '#5f777c', '#6b3f3c'],
    [-4.0, -2.35, 3.72, '#6f8f92', '#8fb0ae', '#a2554a'],
    [-2.35, -0.95, 3.2, '#a58a6c', '#c4ab88', '#4f7a78'],
    [-0.95, 0.6, 2.8, '#7f93a6', '#a0b2c2', '#b07a3e'],
    [0.6, 1.75, 3.05, '#a2776a', '#c09a8a', '#5a6f8a'],
    [1.75, 3.2, 2.85, '#7d9482', '#a2b7a2', '#a2554a'],
    [3.2, 4.8, 2.95, '#4b5a66', '#5f707a', '#4f5f74'],
    [4.8, 6.6, 2.75, '#51555f', '#666b74', '#6b4a3c'],
  ];
  houses.forEach(([x0, x1, eaves, wall, seam, roof], i) => {
    const w = x1 - x0;
    const x = (x0 + x1) / 2;
    const mat = clothMaterial({ base: wall, accent: seam, cell: 6, border: '#e6d7b4', repeat: [1, 1] });
    g.add(block(w - 0.02, eaves - 1.0, 0.05, mat, x, (eaves + 1.0) / 2, wallZ));
    // A shallow roof edge, and one window (some of them lit).
    g.add(block(w + 0.1, 0.12, 0.2, clothMaterial({ base: roof, accent: PALETTE.thread, cell: 5 }), x, eaves + 0.02, wallZ + 0.06));
    const wy = Math.min(eaves - 0.42, floorAt(x) + 1.25);
    if (i > 1) {
      g.add(block(0.36, 0.38, 0.03, frame, x + 0.18, wy, wallZ + 0.035));
      g.add(block(0.28, 0.3, 0.03, i % 2 ? lit : dark, x + 0.18, wy, wallZ + 0.045));
      g.add(block(0.44, 0.04, 0.09, frame, x + 0.18, wy - 0.2, wallZ + 0.06));
    }
  });
  // The presser's board and iron, and two pressed cloths over a line.
  const y = B.portal.y;
  g.add(block(0.6, 0.05, 0.16, std('#d8c39a'), 1.3, y + 0.42, z - 0.24));
  for (const dx of [-0.22, 0.22]) g.add(block(0.035, 0.42, 0.035, frame, 1.3 + dx, y + 0.21, z - 0.24));
  g.add(block(0.14, 0.07, 0.1, std('#4a5a66'), 1.42, y + 0.48, z - 0.24), block(0.1, 0.03, 0.03, std('#8a3a30'), 1.42, y + 0.54, z - 0.24));
  g.add(rope([-0.85, y + 1.32, wallZ + 0.12], [0.5, y + 1.26, wallZ + 0.12], 0.01));
  for (const [x, base2, accent] of [[-0.55, '#c9784f', '#f0d0a0'], [-0.12, '#e3d6b4', '#b99a63']] as const)
    g.add(block(0.32, 0.4, 0.02, clothMaterial({ base: base2, accent, cell: 5, border: PALETTE.thread }), x, y + 1.08, wallZ + 0.13));
  // Both ways out: a low arch on the camera side, seen only from inside.
  for (const o of [B.portal, ...(B.portals ?? [])]) {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.022, 6, 24, Math.PI), std('#d9a860'));
    arch.position.set(o.x, o.y + 0.72, z + 0.2);
    g.add(arch);
  }
  return g;
}

/** Its model: named in the level data, or level 2's workroom. The others keep their greybox until named. */
export function backLayerFile({ backLayer: B }: LevelData): string | undefined {
  const file = B && (B.model ?? (B.kind === 'lane' || B.kind === 'alley' ? undefined : 'shop_back.glb'));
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
    const node = B.kind === 'lane' ? 'back_lane' : B.kind === 'alley' ? 'back_alley' : 'back_room';
    this.root = B.kind === 'lane' ? buildLane(B) : B.kind === 'alley' ? buildAlley(B) : buildRoom(B);
    const file = backLayerFile(level);
    if (!file) return;
    void loadModel(file).then(gltf => {
      const room = gltf?.scene.getObjectByName(node);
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
    // An alley runs behind the whole lane: everything in front of it goes, or it would hang in the air.
    if (this.B.kind === 'alley') area.set(new THREE.Vector3(-Infinity, -Infinity, -Infinity), new THREE.Vector3(Infinity, Infinity, Infinity));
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
      // An alley keeps what hangs on its wall (the door's bar) and the bunting over it.
      if (this.B.kind === 'alley' && box.max.z < this.B.z + 0.12) return;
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
