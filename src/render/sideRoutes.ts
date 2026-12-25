import * as THREE from 'three';
import type { LevelData, Portal, Solid } from '../level/types';
import { PALETTE, clothMaterial, plain } from './fabric';

/**
 * The side routes' parts (H01 §18.49 on), greybox. Each carries the node name that replaces it once the
 * level's own props GLB has it (`userData.glbName`); until then it stays when the models load.
 *   lane_roof    — the plank along the clothes line, the awnings, their posts and lines, and the far roofs
 *   ferry_track_walk — level 5: the walk by the cart track, its hung boards, lanterns, cart, and the far night
 *   roof_ladder  — the ladder let down (03, 05; scales from its top: rolled up → full length)
 *   alley_door   — 03: the door on the rack, 07: the hall's upper door (turns on its left edge)
 *   post_hall_way — level 7: the curtained way into the hall on the lower floor
 */
const WOOD = plain(PALETTE.wood);
const HONEY = plain(PALETTE.honey);
const CREAM = '#e9dcc0';

export function block(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A round cord between two points. */
export function rope(a: [number, number, number], b: [number, number, number], r = 0.014, color = CREAM): THREE.Mesh {
  const p = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(p);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), plain(color));
  m.position.copy(p).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

/** Rails and rungs from y = 0 up to `h` (or down, when negative), facing the camera. */
export function ladderParts(h: number): THREE.Group {
  const g = new THREE.Group();
  for (const dx of [-0.17, 0.17]) g.add(block(0.05, Math.abs(h), 0.05, WOOD, dx, h / 2, 0));
  const n = Math.floor(Math.abs(h) / 0.22);
  for (let i = 0; i < n; i++) g.add(block(0.32, 0.035, 0.045, HONEY, 0, (Math.sign(h) * (i + 0.5) * Math.abs(h)) / n, 0.01));
  return g;
}

const stripes = (a: string, b: string) => [
  clothMaterial({ base: a, accent: b, cell: 5, border: PALETTE.thread }),
  clothMaterial({ base: CREAM, accent: '#c9b68c', cell: 5, border: PALETTE.thread }),
];

/** An awning you can stand on: striped cloth over a thin frame, with a hanging edge in front. */
function awning(b: Solid, colors: [string, string]): THREE.Group {
  const g = new THREE.Group();
  const mats = stripes(...colors);
  const n = Math.max(3, Math.round((b.maxX - b.minX) / 0.27));
  const w = (b.maxX - b.minX) / n;
  const depth = 0.9;
  for (let i = 0; i < n; i++) {
    const x = b.minX + (i + 0.5) * w;
    g.add(block(w, 0.07, depth, mats[i % 2], x, b.top - 0.035, -0.1));
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.03, 16, 1, false, Math.PI / 2, Math.PI), mats[i % 2]);
    edge.rotation.x = Math.PI / 2;
    edge.position.set(x, b.top - 0.06, depth / 2 - 0.1);
    edge.castShadow = true;
    g.add(edge);
  }
  g.add(block(b.maxX - b.minX + 0.04, 0.05, 0.05, WOOD, (b.minX + b.maxX) / 2, b.top - 0.09, -depth / 2 - 0.08));
  return g;
}

/**
 * Roofs far off beyond the hills, seen once the camera has gone up: 02's chimneys on the left, 04's flag
 * tower on the right. Unlit, in the afternoon's own blues, so the haze doesn't wash them out.
 */
function farRoofs(): THREE.Group {
  const g = new THREE.Group();
  const z = -2.5;
  const tint = (color: string) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const flat = (w: number, h: number, color: string, x: number, y: number, dz = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), tint(color));
    m.position.set(x, y + h / 2, z + dz);
    g.add(m);
  };
  const gable = (w: number, h: number, color: string, x: number, y: number) => {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), tint(color));
    m.position.set(x, y, z + 0.01);
    g.add(m);
  };
  const wall = '#5d93a8';
  const roof = '#3f7189';
  const lit = '#ffe0a0';
  // 04: the station tower and its flag, a few roofs around it.
  flat(0.52, 2.2, wall, 6.2, 4.2);
  gable(0.74, 0.42, roof, 6.2, 6.4);
  flat(0.13, 0.2, lit, 6.2, 5.85, 0.02);
  flat(0.03, 0.42, roof, 6.2, 6.78);
  flat(0.36, 0.2, '#d8574a', 6.4, 6.98, 0.02);
  flat(1.0, 1.0, '#6ba1b3', 5.45, 4.2);
  gable(1.2, 0.38, '#4c8096', 5.45, 5.2);
  // 02: the workshop's roof and two chimneys.
  flat(1.5, 1.2, wall, -5.4, 4.2);
  flat(0.2, 0.9, roof, -5.85, 5.5);
  flat(0.16, 0.7, roof, -4.95, 5.5);
  gable(1.8, 0.62, roof, -5.4, 5.4);
  flat(0.15, 0.2, lit, -5.4, 5.05, 0.02);
  flat(0.8, 0.9, '#6ba1b3', -4.2, 4.2);
  gable(1.0, 0.34, '#4c8096', -4.2, 5.1);
  return g;
}

/** Everything of a high route that doesn't move, and the ladder that is always there. */
export function buildRoof(L: LevelData): THREE.Group | null {
  const roof = L.solids.filter((b) => b.style === 'roof');
  if (!roof.length) return null;
  const g = L.id === 'return-ferry' ? buildTrackWalk(roof) : buildLaneRoof(L, roof);
  for (const c of L.climbs ?? []) {
    if (c.needs) continue;
    const l = ladderParts(c.top - c.bottom + 0.45);
    l.position.set(c.x, c.bottom, -0.34);
    g.add(l);
  }
  return g;
}

/** Boards across a walk, their tops at the solid's. */
function boards(b: Solid, n: number, depth: number): THREE.Mesh[] {
  const w = (b.maxX - b.minX) / n;
  return Array.from({ length: n }, (_, i) => block(w - 0.02, 0.07, depth, i % 2 ? HONEY : WOOD, b.minX + (i + 0.5) * w, b.top - 0.035, 0));
}

/**
 * Level 5's walk beside the cart track (H01 §18.50): two fixed stretches on arms from the track, two boards
 * hung from a line of lanterns between them, the parked cart, and the night beyond the houses.
 */
function buildTrackWalk([right, near, far, left]: Solid[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'ferry_track_walk';
  g.userData.glbName = 'ferry_track_walk';
  for (const b of [right, left]) {
    g.add(...boards(b, Math.round((b.maxX - b.minX) / 0.38), 0.56));
    for (let x = b.minX + 0.15; x < b.maxX; x += (b.maxX - b.minX - 0.3) / 2) g.add(block(0.07, 0.08, 0.75, WOOD, x, b.top - 0.11, -0.42));
  }
  // The line: a pole at the river end of each stretch, sagging in between.
  const z = -0.32;
  const a = { x: left.maxX - 0.1, y: left.top + 1.86 };
  const b = { x: right.minX + 0.1, y: right.top + 2.06 };
  for (const [o, floor] of [[a, left.top], [b, right.top]] as const) g.add(block(0.07, o.y - floor + 0.06, 0.07, WOOD, o.x, (o.y + floor) / 2, z));
  const onLine = (x: number) => {
    const u = (x - a.x) / (b.x - a.x);
    return a.y + (b.y - a.y) * u - 0.3 * 4 * u * (1 - u);
  };
  const N = 10;
  for (let i = 0; i < N; i++) {
    const [x0, x1] = [i, i + 1].map((k) => a.x + ((b.x - a.x) * k) / N);
    g.add(rope([x0, onLine(x0), z], [x1, onLine(x1), z]));
  }
  // Each board hangs by two cords at the back, where they don't cross the player.
  for (const s of [near, far]) {
    g.add(...boards(s, 5, 0.5));
    for (const x of [s.minX + 0.07, s.maxX - 0.07]) g.add(rope([x, s.top - 0.04, -0.24], [x, onLine(x), z], 0.012));
  }
  // Small paper lanterns between the cords.
  const lit = new THREE.MeshStandardMaterial({ color: '#ffdf9a', emissive: '#ffb95a', emissiveIntensity: 0.95, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: '#e07a55', emissive: '#c2482c', emissiveIntensity: 0.6, roughness: 0.8 });
  [-1.35, -0.65, 0.45, 1.25].forEach((x, i) => {
    const y = onLine(x) - 0.15;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), i % 2 ? red : lit);
    m.scale.y = 1.15;
    m.position.set(x, y, z);
    g.add(m, block(0.07, 0.025, 0.07, WOOD, x, y + 0.1, z), block(0.07, 0.025, 0.07, WOOD, x, y - 0.1, z));
  });
  // 送貨小車: parked past the ladder, short of one wheel (it lies on the river's catch cloth).
  const cart = new THREE.Group();
  const cloth = clothMaterial({ base: '#3f8f86', accent: '#a7d8c8', cell: 5, border: PALETTE.thread });
  cart.add(block(0.78, 0.26, 0.4, cloth, 0, 0.27, 0), block(0.84, 0.05, 0.46, HONEY, 0, 0.42, 0), block(0.84, 0.05, 0.46, WOOD, 0, 0.13, 0));
  const wheel = (x: number) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 18), plain('#b9824a'));
    w.rotation.x = Math.PI / 2;
    w.position.set(x, 0.1, 0.24);
    w.castShadow = true;
    return w;
  };
  // The bare axle rests on a block.
  cart.add(wheel(-0.26), block(0.05, 0.05, 0.08, WOOD, 0.26, 0.1, 0.24), block(0.16, 0.08, 0.16, HONEY, 0.26, 0.04, 0.18));
  cart.position.set(-4.55, left.top, -0.42);
  g.add(cart, farNight());
  return g;
}

/** Above the river's roofs once the camera is up: a patched moon, stitched stars, 04's tower and 06's chimney. */
function farNight(): THREE.Group {
  const g = new THREE.Group();
  const z = -2.5;
  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, dz = 0, turn = 0) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.set(x, y, z + dz);
    m.rotation.z = turn;
    g.add(m);
  };
  const flat = (w: number, h: number, color: string, x: number, y: number, dz = 0) => add(new THREE.PlaneGeometry(w, h), color, x, y + h / 2, dz);
  const gable = (w: number, h: number, color: string, x: number, y: number) =>
    add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)])), color, x, y, 0.01);
  // The moon: one round cloth with a patch, its edge in running stitch.
  add(new THREE.CircleGeometry(0.52, 48), '#e9dcae', 3.45, 6.25);
  flat(0.3, 0.26, '#d9c78f', 3.3, 6.22, 0.012);
  for (let i = 0; i < 26; i++) {
    const t = (i / 26) * Math.PI * 2;
    add(new THREE.PlaneGeometry(0.075, 0.016), '#a8935c', 3.45 + Math.cos(t) * 0.44, 6.25 + Math.sin(t) * 0.44, 0.012, t + Math.PI / 2);
  }
  // Stars: two crossed stitches each.
  for (const [x, y, s] of [[-4.9, 6.75, 0.09], [-3.9, 6.1, 0.07], [-3.0, 6.7, 0.08], [-1.7, 6.75, 0.09], [-0.2, 6.6, 0.07], [1.3, 6.8, 0.08], [2.55, 5.75, 0.07], [4.5, 6.75, 0.09]])
    for (const t of [0.78, -0.78]) add(new THREE.PlaneGeometry(s * 1.7, 0.018), '#c9d6ee', x, y, 0.01, t);
  // 04 (left): the station tower with its flag; 06 (right): the dyehouse's chimney. Dark, windows lit.
  const wall = '#2b3d5c';
  const roof = '#223150';
  const lit = '#ffc873';
  flat(0.5, 1.55, wall, -5.9, 4.45);
  gable(0.72, 0.42, roof, -5.9, 6.0);
  flat(0.13, 0.2, lit, -5.9, 5.45, 0.02);
  flat(0.03, 0.4, roof, -5.9, 6.36);
  flat(0.34, 0.19, '#a8473f', -5.72, 6.56, 0.02);
  flat(1.1, 0.95, '#304363', -5.0, 4.5);
  gable(1.3, 0.38, '#26375a', -5.0, 5.45);
  flat(1.6, 0.9, wall, 5.5, 4.5);
  gable(1.9, 0.5, roof, 5.5, 5.4);
  flat(0.24, 1.3, '#26375a', 5.05, 5.2);
  flat(0.13, 0.18, lit, 5.75, 4.95, 0.02);
  for (const [x, y, s] of [[5.12, 6.72, 0.1], [5.24, 6.95, 0.14], [5.42, 7.24, 0.18]]) add(new THREE.CircleGeometry(s, 20), '#3d5273', x, y);
  return g;
}

/** Level 3's roof (H01 §18.49). */
function buildLaneRoof(L: LevelData, roof: Solid[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'lane_roof';
  g.userData.glbName = 'lane_roof';
  const [plank, ...awnings] = roof;
  const house = awnings.pop()!;
  // The plank: boards laid on arms from the old clothes poles.
  const n = 9;
  const w = (plank.maxX - plank.minX) / n;
  for (let i = 0; i < n; i++) g.add(block(w - 0.02, 0.07, 0.56, i % 2 ? HONEY : WOOD, plank.minX + (i + 0.5) * w, plank.top - 0.035, 0));
  for (const x of [plank.minX + 0.12, plank.maxX - 0.1]) {
    g.add(block(0.07, 0.07, 1.3, WOOD, x, plank.top - 0.1, -0.5));
    // Poles carrying the high line.
    g.add(block(0.07, 1.62, 0.07, WOOD, x, plank.top + 0.75, -0.36));
  }
  const lineY = plank.top + 1.5;
  const lineZ = -0.36;
  g.add(rope([plank.minX + 0.12, lineY, lineZ], [plank.maxX - 0.1, lineY, lineZ]));
  // Small washing on it, clear of the player's head.
  for (const [x, width, h, base, accent] of [
    [2.0, 0.34, 0.42, '#3f8f86', '#a7d8c8'], [2.5, 0.28, 0.34, CREAM, '#c9b68c'], [3.75, 0.4, 0.5, '#b8473a', '#e7c66b'],
    [4.3, 0.26, 0.36, '#d9a63a', '#f3e2bd'], [4.75, 0.34, 0.44, '#4c6aa0', '#b9cbe8'],
  ] as [number, number, number, string, string][])
    g.add(block(width, h, 0.02, clothMaterial({ base, accent, cell: 5, border: PALETTE.thread }), x, lineY - h / 2, lineZ));
  // The line goes on down to the left; each awning hangs from it by two cords.
  const post = { x: house.maxX - 0.1, y: house.top + 1.25 };
  g.add(block(0.07, post.y - house.top + 0.1, 0.07, WOOD, post.x, (post.y + house.top) / 2, lineZ));
  g.add(rope([plank.minX + 0.12, lineY, lineZ], [post.x, post.y, lineZ]));
  const onLine = (x: number) => post.y + ((x - post.x) / (plank.minX + 0.12 - post.x)) * (lineY - post.y);
  const colors: [string, string][] = [['#3f8f86', '#a7d8c8'], ['#b8473a', '#e7c66b'], ['#d9a63a', '#f3e2bd']];
  awnings.forEach((b, i) => {
    g.add(awning(b, colors[i % colors.length]));
    for (const x of [b.minX + 0.06, b.maxX - 0.06]) g.add(rope([x, b.top - 0.06, -0.5], [x, onLine(x), lineZ], 0.01));
  });
  // The big one over the rack: a post on the left, the line's own post on the right.
  g.add(awning(house, ['#4c6aa0', '#b9cbe8']));
  const px = house.minX + 0.14;
  const floor = L.solids.find((b) => b.style !== 'roof' && px > b.minX && px <= b.maxX)?.top ?? 0;
  g.add(block(0.08, house.top - 0.1 - floor, 0.08, WOOD, px, (house.top - 0.1 + floor) / 2, -0.62));
  g.add(farRoofs());
  return g;
}

/** Level 7's way into the hall on the lower floor: a frame with a parted curtain, warm light behind. */
export function buildHallWay({ x, y }: Portal): THREE.Group {
  const g = new THREE.Group();
  g.name = g.userData.glbName = 'post_hall_way';
  const z = -1.3;
  const [w, h] = [0.62, 1.12];
  g.add(block(w, h, 0.02, new THREE.MeshStandardMaterial({ color: '#c98a45', emissive: '#a8641f', emissiveIntensity: 0.55, roughness: 1 }), x, y + h / 2, z - 0.06));
  for (const d of [-1, 1]) {
    g.add(block(0.08, h + 0.06, 0.1, WOOD, x + d * (w / 2 + 0.04), y + h / 2, z));
    g.add(block(0.17, h - 0.06, 0.03, clothMaterial({ base: '#2f5d66', accent: '#8fc0b4', cell: 5, border: PALETTE.thread }), x + d * (w / 2 - 0.085), y + h / 2, z - 0.02));
  }
  g.add(block(w + 0.26, 0.1, 0.14, WOOD, x, y + h + 0.06, z));
  // A small envelope over the lintel, so it reads as the post's own door.
  g.add(block(0.24, 0.16, 0.03, plain(CREAM), x, y + h + 0.2, z + 0.02), block(0.05, 0.05, 0.02, plain('#b8473a'), x, y + h + 0.2, z + 0.045));
  return g;
}

/** The ladder let down from the roof: hangs from its top edge, rolled up until then (mechanisms.ts scales it). */
export function buildDropLadder(x: number, top: number, bottom: number, z: number): THREE.Group {
  const g = ladderParts(bottom - top);
  g.position.set(x, top, z);
  g.userData.glbName = 'roof_ladder';
  return g;
}

/** A side route's door: the panel turns on its left edge; frame and lintel stay. The bar hangs on the side it is worked from. */
export function buildAlleyDoor(x: number, w: number, h: number, y: number, z: number, front = false): { main: THREE.Group; frame: THREE.Group; bar: THREE.Group } {
  const main = new THREE.Group();
  main.position.set(x - w / 2, y, z);
  main.userData.glbName = 'alley_door';
  main.add(block(w, h, 0.04, clothMaterial({ base: '#b0562f', accent: '#e7b066', cell: 6, border: PALETTE.thread }), w / 2, h / 2, 0));
  for (const dy of [0.22, h - 0.22]) main.add(block(w - 0.06, 0.07, 0.06, HONEY, w / 2, dy, 0));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), plain(PALETTE.brass, { metalness: 0.6, roughness: 0.4 }));
  knob.position.set(w - 0.09, h * 0.48, 0.05);
  main.add(knob);
  const frame = new THREE.Group();
  frame.userData.glbName = 'alley_door';
  for (const dx of [-w / 2 - 0.05, w / 2 + 0.05]) frame.add(block(0.08, h + 0.06, 0.1, WOOD, x + dx, y + h / 2, z));
  frame.add(block(w + 0.24, 0.1, 0.14, WOOD, x, y + h + 0.06, z));
  // The bar: on the wall by the door (seen from the alley in level 3), turned up once it is off.
  const bar = new THREE.Group();
  bar.position.set(x + w / 2 + 0.12, y + 0.55, front ? z + 0.09 : -1.93);
  bar.add(block(0.4, 0.07, 0.05, plain('#c23b30'), -0.18, 0, 0), block(0.09, 0.09, 0.07, HONEY, 0, 0, 0.01));
  return { main, frame, bar };
}
