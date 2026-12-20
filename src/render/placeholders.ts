import * as THREE from 'three';
import type { LevelData } from '../level/types';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, brass, clothMaterial, patchworkTexture, plain, quiltTexture, ropeTexture } from './fabric';

/**
 * Placeholder art, sized to the level data. Codex's GLB assets replace these
 * (see public/assets/README.md); gameplay never reads positions from here.
 */

function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A dashed running stitch between two points. */
function stitchLine(from: THREE.Vector3, to: THREE.Vector3, dash = 0.11, gap = 0.08, color = PALETTE.thread) {
  const dir = to.clone().sub(from);
  const len = dir.length();
  const count = Math.max(1, Math.floor(len / (dash + gap)));
  const geo = new THREE.BoxGeometry(dash, 0.018, 0.018);
  const mesh = new THREE.InstancedMesh(geo, plain(color, { roughness: 0.7 }), count);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize());
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const p = from.clone().addScaledVector(dir, (i + 0.5) / count);
    m.compose(p, q, new THREE.Vector3(1, 1, 1));
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

export function makeEyelet(radius = 0.09) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.32, 12, 28), brass());
  ring.castShadow = true;
  return ring;
}

export interface SceneryHandles {
  root: THREE.Group;
  upperEyelet: THREE.Object3D;
  lowerEyelet: THREE.Object3D;
  flapPivot: THREE.Object3D;
  /** Cords/handles that operate the cover (hidden once it is flipped). */
  coverCords: THREE.Object3D[];
  /** Fixed-end stitches of the cloth on the left bank. */
  rootStitch: THREE.Object3D;
  /** Exit gate door: panel rolls up toward its top edge. */
  doorPanel: THREE.Object3D;
  doorRoll: THREE.Object3D;
  /** Level 1: touch latch ring. */
  latchRing?: THREE.Object3D;
  /** Level 2 props. */
  rack?: THREE.Object3D;
  pulley?: THREE.Object3D;
  rackRope?: THREE.Line;
  checkPawl?: THREE.Object3D;
  doorBar?: THREE.Object3D;
  sample?: THREE.Object3D;
  /** Everything that is interactive or animated (kept when a scene GLB replaces the static set). */
  props: THREE.Object3D[];
}

function cord(points: [number, number, number][], color: string = PALETTE.thread): THREE.Line {
  const geo = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color }));
  line.frustumCulled = false;
  return line;
}

export function buildScenery(L: LevelData): SceneryHandles {
  const root = new THREE.Group();
  root.name = 'placeholder-scenery';
  const props: THREE.Object3D[] = [];
  const prop = <T extends THREE.Object3D>(o: T): T => {
    root.add(o);
    props.push(o);
    return o;
  };
  const { back, front } = L.depth;
  const depth = front - back;
  const zMid = (front + back) / 2;
  const zf = front + 0.04;
  const lowestTop = Math.min(...L.solids.map((b) => b.top));

  // Backdrop quilt.
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 11),
    new THREE.MeshStandardMaterial({ map: quiltTexture(), roughness: 1 }),
  );
  backdrop.position.set(0, 2.2, back - 0.9);
  backdrop.receiveShadow = true;
  root.add(backdrop);

  const indigo = clothMaterial({ base: PALETTE.indigo, accent: '#8fa0d8', cell: 6, repeat: [3, 2] });
  const indigoDeep = clothMaterial({ base: PALETTE.indigoDeep, accent: '#6d7fbf', cell: 6, repeat: [3, 1] });
  const felt = clothMaterial({ base: PALETTE.felt, accent: PALETTE.feltDark, cell: 5, repeat: [4, 1] });
  const honey = clothMaterial({ base: PALETTE.honey, accent: '#7a4a1c', cell: 3 }, { roughness: 0.75 });

  // Terrain from the level's solids.
  for (const b of L.solids) {
    const w = b.maxX - b.minX;
    const cx = (b.minX + b.maxX) / 2;
    if (b.style === 'bank' || b.style === 'platform') {
      const h = b.top - 0.08 - b.bottom;
      root.add(box(w, h, depth, indigo, cx, b.bottom + h / 2, zMid));
      root.add(box(w + 0.06, 0.1, depth + 0.06, felt, cx, b.top - 0.05, zMid));
      root.add(stitchLine(new THREE.Vector3(b.minX + 0.1, b.top - 0.1, zf), new THREE.Vector3(b.maxX - 0.1, b.top - 0.1, zf)));
      if (b.style === 'bank') {
        // Corner stitches down the inner edges.
        for (const edge of [b.minX, b.maxX]) {
          if (Math.abs(edge) > 6) continue;
          root.add(stitchLine(new THREE.Vector3(edge, b.top - 0.25, zf), new THREE.Vector3(edge, lowestTop + 0.1, zf)));
        }
      } else {
        // Double stitch marks a standable thick edge; posts behind the play plane hold it up.
        root.add(stitchLine(new THREE.Vector3(b.minX + 0.1, b.bottom + 0.06, zf), new THREE.Vector3(b.maxX - 0.1, b.bottom + 0.06, zf)));
        for (const x of [b.minX + 0.3, cx, b.maxX - 0.3]) {
          root.add(box(0.12, b.bottom - lowestTop, 0.12, honey, x, (b.bottom + lowestTop) / 2, back + 0.2));
        }
      }
    } else if (b.style === 'floor') {
      const h = b.top - b.bottom;
      root.add(box(w, h, depth, indigoDeep, cx, b.bottom + h / 2, zMid));
      root.add(stitchLine(new THREE.Vector3(b.minX + 0.15, b.top - 0.06, front + 0.03), new THREE.Vector3(b.maxX - 0.15, b.top - 0.06, front + 0.03)));
    } else {
      const h = b.top - b.bottom;
      root.add(box(w, h, depth, indigoDeep, cx, b.bottom + h / 2, zMid));
    }
  }

  // Fixed end of the cloth: a stitched patch on the left bank lip.
  const rootStitch = new THREE.Group();
  for (const dz of [-0.3, 0, 0.3]) {
    rootStitch.add(stitchLine(new THREE.Vector3(-0.12, 0, dz), new THREE.Vector3(0.05, 0, dz), 0.05, 0.03, '#5a2a1a'));
  }
  rootStitch.position.set(L.cloth.root.x, L.cloth.root.y + 0.02, 0);
  prop(rootStitch);

  // Eyelets.
  const upperEyelet = prop(makeEyelet(0.1));
  upperEyelet.position.set(L.eyelets.upper.x + 0.06, L.eyelets.upper.y + 0.1, 0.0);
  const lowerEyelet = prop(makeEyelet(0.09));
  (lowerEyelet as THREE.Mesh).material = new THREE.MeshStandardMaterial({
    color: PALETTE.jade,
    roughness: 0.4,
    metalness: 0.5,
    emissive: '#1d4d3d',
  });
  lowerEyelet.position.set(L.eyelets.lower.x, L.eyelets.lower.y + 0.02, 0.1);

  // The cover: hinged at the lip, hiding the low eyelet behind it.
  const F = L.cover;
  const flapPivot = new THREE.Group();
  flapPivot.position.set((F.minX + F.maxX) / 2, F.hingeY, F.z);
  const fw = F.maxX - F.minX;
  const fh = F.hingeY - F.bottomY;
  const flapFront = new THREE.Mesh(
    new THREE.PlaneGeometry(fw, fh),
    clothMaterial({ base: PALETTE.flap, accent: '#f0b08a', cell: 7, border: PALETTE.thread, repeat: [1, 3] }),
  );
  flapFront.position.y = -fh / 2;
  flapFront.castShadow = true;
  const flapBack = new THREE.Mesh(
    new THREE.PlaneGeometry(fw, fh),
    clothMaterial(
      { base: PALETTE.sheetLining, accent: '#2f6e64', cell: 7, border: '#2f6e64', repeat: [1, 3] },
      { emissive: '#1b3a36' },
    ),
  );
  flapBack.position.set(0, -fh / 2, -0.01);
  flapBack.rotation.y = Math.PI;
  flapPivot.add(flapFront, flapBack);
  flapPivot.add(stitchLine(new THREE.Vector3(-fw / 2, -0.06, 0.012), new THREE.Vector3(fw / 2, -0.06, 0.012), 0.07, 0.05));
  prop(flapPivot);

  // Cover handles: a cord along the platform to a toggle, and an auxiliary rope reachable from below.
  const coverCords: THREE.Object3D[] = [];
  for (const h of F.handles ?? []) {
    const g = new THREE.Group();
    const toggle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10), honey);
    toggle.rotation.z = Math.PI / 2;
    if (h.y >= F.hingeY - 0.01) {
      toggle.position.set(h.x, h.y + 0.05, 0.3);
      g.add(cord([[F.maxX, F.hingeY + 0.02, F.z], [F.maxX + 0.3, h.y + 0.05, 0.4], [h.x, h.y + 0.05, 0.3]]));
    } else {
      toggle.position.set(h.x, h.y + 0.75, F.z + 0.07);
      g.add(cord([[h.x, F.hingeY - 0.15, F.z + 0.05], [h.x, h.y + 0.75, F.z + 0.07]]));
    }
    g.add(toggle);
    coverCords.push(prop(g));
  }

  // Level 1: valley latch, a jade pull ring on a cord.
  let latchRing: THREE.Object3D | undefined;
  if (L.touchLatch) {
    const latch = new THREE.Group();
    latch.position.set(L.touchLatch.x, L.touchLatch.y, 0);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 8), plain(PALETTE.thread));
    c.position.y = 0.16;
    latch.add(c);
    latchRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.1, 0.03, 10, 24),
      new THREE.MeshStandardMaterial({ color: PALETTE.jade, roughness: 0.4, metalness: 0.4, emissive: '#1d4d3d' }),
    );
    latchRing.position.y = 0.42;
    latchRing.castShadow = true;
    latch.add(latchRing);
    prop(latch);
  }

  // Exit gate: wooden frame with a cloth door that rolls up when opened.
  const G = L.exit.gate;
  const gw = G.maxX - G.minX;
  const gh = G.top - G.bottom;
  const gx = (G.minX + G.maxX) / 2;
  const wood = plain(PALETTE.wood);
  root.add(box(0.1, gh + 0.1, 0.16, wood, G.minX - 0.05, G.bottom + gh / 2, -0.25));
  root.add(box(0.1, gh + 0.1, 0.16, wood, G.maxX + 0.05, G.bottom + gh / 2, -0.25));
  root.add(box(gw + 0.28, 0.12, 0.2, wood, gx, G.top + 0.06, -0.25));
  const doorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(gw + 0.04, gh),
    clothMaterial({ base: PALETTE.door, accent: '#f2c08c', cell: 6, border: PALETTE.thread, repeat: [1, 2] }),
  );
  doorPanel.geometry.translate(0, -gh / 2, 0);
  doorPanel.position.set(gx, G.top, -0.22);
  doorPanel.castShadow = true;
  prop(doorPanel);
  const doorRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, gw + 0.08, 12),
    clothMaterial({ base: PALETTE.door, accent: '#f2c08c' }),
  );
  doorRoll.rotation.z = Math.PI / 2;
  doorRoll.position.set(gx, G.top - 0.02, -0.18);
  doorRoll.visible = false;
  prop(doorRoll);

  const handles: SceneryHandles = {
    root, upperEyelet, lowerEyelet, flapPivot, coverCords, rootStitch, doorPanel, doorRoll, latchRing, props,
  };

  // Level 2: pulley, tool rack, check latch, door bar, sample patch.
  const R = L.rack;
  if (R) {
    const pulley = new THREE.Group();
    pulley.position.set(R.pulley.x, R.pulley.y, R.pulley.z);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 24), honey);
    wheel.rotation.x = Math.PI / 2;
    pulley.add(wheel);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.1), plain(PALETTE.wood));
      spoke.rotation.z = (i * Math.PI) / 4;
      pulley.add(spoke);
    }
    handles.pulley = prop(pulley);
    root.add(box(0.1, R.pulley.y - L.eyelets.upper.y + 0.3, 0.1, wood, R.pulley.x, (R.pulley.y + L.eyelets.upper.y) / 2, R.pulley.z - 0.12));

    const rack = new THREE.Group();
    const rw = R.maxX - R.minX;
    for (const x of [-rw / 2, rw / 2]) rack.add(box(0.07, 0.9, 0.07, honey, x, 0.45, 0));
    for (const y of [0.25, 0.6, 0.88]) rack.add(box(rw + 0.07, 0.04, 0.24, honey, 0, y, 0));
    // A few tools: spools and a folded patch.
    const toolColors = ['#8e3423', '#6e7536', '#d9c7a3'];
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12), plain(toolColors[i]));
      sp.position.set(-rw / 3 + (i * rw) / 3, 0.69, 0);
      rack.add(sp);
    }
    rack.add(box(0.3, 0.06, 0.18, plain(PALETTE.door), 0.1, 0.3, 0));
    rack.position.set((R.minX + R.maxX) / 2, R.restY, R.z);
    handles.rack = prop(rack);
    handles.rackRope = prop(cord([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], '#f6e3b8'));

    // Check latch (止回扣): brass base with a pawl that drops when latched.
    const check = new THREE.Group();
    check.position.set(R.check.x, R.check.y, -0.15);
    check.add(box(0.22, 0.08, 0.16, brass(), 0, 0.04, 0));
    const pawl = new THREE.Group();
    pawl.position.set(-0.08, 0.1, 0);
    const arm = box(0.2, 0.04, 0.06, brass(), 0.1, 0, 0);
    pawl.add(arm);
    pawl.rotation.z = 0.7;
    check.add(pawl);
    handles.checkPawl = pawl;
    prop(check);
  }

  const B = L.doorBar;
  if (B) {
    root.add(box(0.1, 0.8, 0.1, wood, B.x, B.y + 0.4, -0.2));
    const bar = box(0.9, 0.08, 0.1, honey, (B.x + G.minX) / 2 + 0.2, B.y + 0.62, -0.18);
    handles.doorBar = prop(bar);
    // Pull ring by the low eyelet, tied to the bar; and the bar's other end runs up to the check latch.
    prop(cord([[L.eyelets.lower.x + 0.05, L.eyelets.lower.y + 0.05, 0.05], [B.x - 0.1, B.y + 0.62, -0.15]], '#b8e6cf'));
    if (R) prop(cord([[B.x + 0.3, B.y + 0.62, -0.18], [R.check.x, R.check.y - 0.3, -0.18]], '#e9c58a'));
  }

  const S = L.sample;
  if (S) {
    const beamY = S.at.y + 0.2;
    root.add(box(1.7, 0.08, 0.1, honey, S.at.x, beamY, S.at.z));
    for (const dx of [-0.8, 0.8]) root.add(box(0.08, beamY - lowestTop, 0.08, honey, S.at.x + dx, (beamY + lowestTop) / 2, S.at.z));
    const patch = new THREE.Group();
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.3),
      clothMaterial({ base: '#b9824a', accent: '#5f3b14', cell: 4, border: PALETTE.thread }, { side: THREE.DoubleSide }),
    );
    cloth.position.y = -0.17;
    patch.add(cloth);
    // Two long slanted stitches: the old supply-route mark.
    for (const dx of [-0.05, 0.05]) {
      const st = box(0.025, 0.24, 0.01, plain(PALETTE.thread), dx, -0.17, 0.01);
      st.rotation.z = 0.5;
      patch.add(st);
    }
    patch.position.set(S.at.x, beamY - 0.02, S.at.z + 0.08);
    handles.sample = prop(patch);
  }

  return handles;
}

export interface ActorHandles {
  root: THREE.Group;
  /** Everything above the shoes: bobs, and leans back while pulling. */
  body: THREE.Group;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  height: number;
}

/**
 * 線軸小工 placeholder (0.9 units, feet at origin, facing +Z), proportioned after
 * art/reference/hero-final.png: big burlap head with two vertical embroidered eyes,
 * rust/olive patchwork beret with a top loop, upright spool with wooden flanges and
 * rust rope windings, olive sleeves with cream cuffs and burlap mitts, brown leather
 * satchel on the right hip with a strap across the chest, big round ochre shoes.
 */
export function buildActor(): ActorHandles {
  const root = new THREE.Group();
  root.name = 'placeholder-actor';
  const body = new THREE.Group();
  root.add(body);

  const burlap = clothMaterial({ base: '#d2b383', accent: '#8a6a3e', cell: 4 });
  const wood = clothMaterial({ base: '#c7883f', accent: '#7a4a1c', cell: 3 }, { roughness: 0.7 });
  const olive = clothMaterial({ base: '#5f6b33', accent: '#2f3518', cell: 5 });
  const cream = clothMaterial({ base: '#e6d6b5', accent: '#9c8a66', cell: 3 });
  const leather = plain('#7a4a28', { roughness: 0.65 });
  const stitch = plain('#eedcae', { roughness: 0.7 });
  const shadowed = <T extends THREE.Object3D>(o: T) => {
    o.traverse((c) => ((c as THREE.Mesh).isMesh ? (c.castShadow = true) : null));
    return o;
  };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = body) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // --- Spool body: flanges + rope windings ---
  mesh(new THREE.CylinderGeometry(0.13, 0.135, 0.05, 28), wood).position.y = 0.19;
  const rope = mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.28, 28),
    new THREE.MeshStandardMaterial({ map: ropeTexture(), roughness: 0.9 }),
  );
  (rope.material as THREE.MeshStandardMaterial).map!.repeat.set(3, 1);
  rope.position.y = 0.355;
  mesh(new THREE.CylinderGeometry(0.135, 0.13, 0.05, 28), wood).position.y = 0.52;

  // --- Head: big rounded burlap block ---
  const head = mesh(new RoundedBoxGeometry(0.32, 0.25, 0.26, 4, 0.08), burlap);
  head.position.y = 0.665;
  for (const x of [-0.045, 0.045]) {
    const eye = mesh(new THREE.BoxGeometry(0.022, 0.056, 0.012), plain('#3a1c10'));
    eye.position.set(x, 0.665, 0.131);
  }
  // Cheek seam.
  const seam = stitchLine(new THREE.Vector3(-0.115, 0.57, 0.125), new THREE.Vector3(-0.14, 0.72, 0.112), 0.022, 0.018);
  seam.scale.set(1, 1, 0.5);
  body.add(seam);

  // --- Patchwork beret with a loop on top ---
  const hat = new THREE.Group();
  hat.position.set(0.02, 0.77, -0.01);
  hat.rotation.z = -0.16;
  hat.rotation.x = -0.1;
  body.add(hat);
  const crown = mesh(
    new THREE.SphereGeometry(0.225, 28, 16),
    new THREE.MeshStandardMaterial({ map: patchworkTexture(), roughness: 0.95 }),
    hat,
  );
  crown.scale.set(1.12, 0.62, 1.05);
  crown.position.y = 0.045;
  const band = mesh(new THREE.TorusGeometry(0.175, 0.026, 10, 32), clothMaterial({ base: '#8a3520', accent: '#3a140a', cell: 4 }), hat);
  band.rotation.x = Math.PI / 2;
  band.scale.set(1.1, 1.05, 1);
  // Fabric tab loop on top (a folded strip, not a metal ring).
  const loop = mesh(new THREE.TorusGeometry(0.034, 0.016, 8, 16, Math.PI * 1.4), cream, hat);
  loop.position.set(-0.03, 0.18, 0);
  loop.rotation.set(0, 0, 0.15 - Math.PI * 0.2);
  loop.scale.set(1, 1.25, 1.6);

  // --- Arms: olive sleeves, cream knit cuffs, burlap mitts ---
  const arm = (side: 1 | -1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.15, 0.46, 0);
    const sleeve = mesh(new THREE.SphereGeometry(0.062, 16, 12), olive, g);
    sleeve.scale.set(1, 1.3, 1);
    sleeve.position.set(side * 0.025, -0.035, 0);
    const cuff = mesh(new THREE.TorusGeometry(0.045, 0.022, 8, 18), cream, g);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.04, -0.105, 0.01);
    const mitt = mesh(new THREE.SphereGeometry(0.05, 16, 12), burlap, g);
    mitt.scale.set(1, 1.1, 1);
    mitt.position.set(side * 0.04, -0.15, 0.015);
    body.add(g);
    return g;
  };
  const armL = arm(1); // character's left (viewer's right when facing camera)
  const armR = arm(-1);

  // --- Satchel on the right hip, strap across the chest ---
  const bag = new THREE.Group();
  bag.position.set(-0.15, 0.27, 0.1);
  bag.rotation.y = -0.25;
  mesh(new THREE.BoxGeometry(0.15, 0.15, 0.045), leather, bag);
  const patch = mesh(new THREE.BoxGeometry(0.085, 0.07, 0.006), cream, bag);
  patch.position.set(0, -0.01, 0.025);
  bag.add(stitchLine(new THREE.Vector3(-0.065, 0.06, 0.026), new THREE.Vector3(0.065, 0.06, 0.026), 0.018, 0.012));
  body.add(bag);
  const from = new THREE.Vector3(-0.12, 0.33, 0.115);
  const to = new THREE.Vector3(0.1, 0.5, 0.115);
  const strap = mesh(new THREE.BoxGeometry(0.024, from.distanceTo(to), 0.012), leather);
  strap.position.copy(from).add(to).multiplyScalar(0.5);
  strap.rotation.z = -Math.atan2(to.x - from.x, to.y - from.y);

  // --- Big round ochre shoes with stitched soles (animated) ---
  const shoeMat = clothMaterial({ base: '#b27a33', accent: '#5f3b14', cell: 4 });
  const shoe = (side: 1 | -1) => {
    const g = new THREE.Group();
    g.position.set(side * 0.11, 0, 0.02);
    g.userData.base = g.position.clone();
    const s = mesh(new THREE.SphereGeometry(0.1, 20, 14), shoeMat, g);
    s.scale.set(1.0, 0.72, 1.3);
    s.position.y = 0.072;
    const sole = mesh(new THREE.TorusGeometry(0.098, 0.006, 6, 28), stitch, g);
    sole.rotation.x = Math.PI / 2;
    sole.scale.set(1.0, 1.3, 1);
    sole.position.y = 0.05;
    root.add(g);
    return g;
  };
  const footL = shoe(1);
  const footR = shoe(-1);

  shadowed(root);
  // Normalise to the agreed 0.9-unit height (hat loop included), like a delivered GLB.
  const height = 0.9;
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  root.scale.setScalar(height / size.y);
  return { root, body, footL, footR, armL, armR, height };
}
