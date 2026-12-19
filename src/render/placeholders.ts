import * as THREE from 'three';
import type { LevelData } from '../level/types';
import { PALETTE, brass, clothMaterial, plain, quiltTexture } from './fabric';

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
  latchRing: THREE.Object3D;
  doorPanel: THREE.Object3D;
  doorRoll: THREE.Object3D;
  /** Fixed-end stitches of the cloth on the left bank. */
  rootStitch: THREE.Object3D;
}

export function buildScenery(L: LevelData): SceneryHandles {
  const root = new THREE.Group();
  root.name = 'placeholder-scenery';
  const { back, front } = L.depth;
  const depth = front - back;
  const zMid = (front + back) / 2;
  const bottom = -1.2;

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

  // Banks: indigo heavy cloth blocks topped with warm felt.
  const banks: [number, number][] = [
    [L.leftBank.minX, L.leftBank.maxX],
    [L.rightBank.minX, L.rightBank.maxX],
  ];
  for (const [a, b] of banks) {
    const w = b - a;
    const h = L.bankTop - 0.08 - bottom;
    root.add(box(w, h, depth, indigo, (a + b) / 2, bottom + h / 2, zMid));
    root.add(box(w + 0.06, 0.1, depth + 0.06, felt, (a + b) / 2, L.bankTop - 0.05, zMid));
    // Coarse stitches along the felt's front edge and down the valley-side corner.
    const zf = front + 0.04;
    root.add(stitchLine(new THREE.Vector3(a + 0.1, L.bankTop - 0.1, zf), new THREE.Vector3(b - 0.1, L.bankTop - 0.1, zf)));
    const edge = a > 0 ? a : b;
    root.add(stitchLine(new THREE.Vector3(edge, L.bankTop - 0.25, zf), new THREE.Vector3(edge, L.valleyFloor + 0.1, zf)));
  }

  // Valley floor.
  const vw = L.rightBank.minX - L.leftBank.maxX;
  const vh = L.valleyFloor - bottom;
  root.add(box(vw, vh, depth, indigoDeep, 0, bottom + vh / 2, zMid));
  root.add(
    stitchLine(
      new THREE.Vector3(L.leftBank.maxX + 0.15, L.valleyFloor - 0.06, front + 0.03),
      new THREE.Vector3(L.rightBank.minX - 0.15, L.valleyFloor - 0.06, front + 0.03),
    ),
  );

  // Fixed end of the cloth: a stitched patch on the left bank lip.
  const rootStitch = new THREE.Group();
  for (const dz of [-0.3, 0, 0.3]) {
    const s = stitchLine(new THREE.Vector3(-0.12, 0, dz), new THREE.Vector3(0.05, 0, dz), 0.05, 0.03, '#5a2a1a');
    rootStitch.add(s);
  }
  rootStitch.position.set(L.cloth.root.x, L.cloth.root.y + 0.02, 0);
  root.add(rootStitch);

  // Eyelets.
  const upperEyelet = makeEyelet(0.1);
  upperEyelet.position.set(L.eyelets.upper.x + 0.06, L.eyelets.upper.y + 0.1, 0.0);
  root.add(upperEyelet);
  const lowerEyelet = makeEyelet(0.09);
  (lowerEyelet as THREE.Mesh).material = new THREE.MeshStandardMaterial({
    color: PALETTE.jade,
    roughness: 0.4,
    metalness: 0.5,
    emissive: '#1d4d3d',
  });
  lowerEyelet.position.set(L.eyelets.lower.x, L.eyelets.lower.y + 0.02, 0.1);
  root.add(lowerEyelet);

  // The hanging flap: hinged at the bank lip, hiding the low eyelet behind it.
  const F = L.flap;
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
  // Hinge stitches.
  flapPivot.add(stitchLine(new THREE.Vector3(-fw / 2, -0.06, 0.012), new THREE.Vector3(fw / 2, -0.06, 0.012), 0.07, 0.05));
  root.add(flapPivot);

  // Valley latch: a jade pull ring on a cord.
  const latch = new THREE.Group();
  latch.position.set(L.latch.x, L.valleyFloor, 0);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 8), plain(PALETTE.thread));
  cord.position.y = 0.16;
  latch.add(cord);
  const latchRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.1, 0.03, 10, 24),
    new THREE.MeshStandardMaterial({ color: PALETTE.jade, roughness: 0.4, metalness: 0.4, emissive: '#1d4d3d' }),
  );
  latchRing.position.y = 0.42;
  latchRing.castShadow = true;
  latch.add(latchRing);
  root.add(latch);

  // Exit: wooden frame with a stitched-shut cloth door that rolls up when opened.
  const E = L.exit;
  const wood = plain(PALETTE.wood);
  const doorH = 1.2;
  root.add(box(0.1, doorH + 0.1, 0.16, wood, E.x - 0.42, L.bankTop + doorH / 2, -0.25));
  root.add(box(0.1, doorH + 0.1, 0.16, wood, E.x + 0.42, L.bankTop + doorH / 2, -0.25));
  root.add(box(0.98, 0.12, 0.2, wood, E.x, L.bankTop + doorH + 0.06, -0.25));
  const doorPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.74, doorH),
    clothMaterial({ base: PALETTE.door, accent: '#f2c08c', cell: 6, border: PALETTE.thread, repeat: [1, 2] }),
  );
  doorPanel.geometry.translate(0, -doorH / 2, 0);
  doorPanel.position.set(E.x, L.bankTop + doorH, -0.22);
  doorPanel.castShadow = true;
  root.add(doorPanel);
  const doorRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.78, 12),
    clothMaterial({ base: PALETTE.door, accent: '#f2c08c' }),
  );
  doorRoll.rotation.z = Math.PI / 2;
  doorRoll.position.set(E.x, L.bankTop + doorH - 0.02, -0.18);
  doorRoll.visible = false;
  root.add(doorRoll);

  return { root, upperEyelet, lowerEyelet, flapPivot, latchRing, doorPanel, doorRoll, rootStitch };
}

export interface ActorHandles {
  root: THREE.Group;
  body: THREE.Group;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  height: number;
}

/**
 * 線軸小工 placeholder (~0.9 units): red-brown upright spool, pumpkin patchwork cap,
 * straight embroidered eyes, mustard flat shoes, brown cross-body tool bag at the side.
 */
export function buildActor(): ActorHandles {
  const root = new THREE.Group();
  root.name = 'placeholder-actor';
  const body = new THREE.Group();
  root.add(body);
  const spool = plain('#8b3b2b', { roughness: 0.8 });
  const wood = plain('#d0a26a', { roughness: 0.7 });
  const add = (m: THREE.Mesh) => {
    m.castShadow = true;
    body.add(m);
    return m;
  };

  add(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 24), wood)).position.y = 0.11;
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.44, 24), spool)).position.y = 0.35;
  // Thread wraps.
  for (const y of [0.22, 0.3, 0.38, 0.46]) {
    add(new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.012, 6, 24), plain('#a54a35'))).position.y = y;
    body.children[body.children.length - 1].rotation.x = Math.PI / 2;
  }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.05, 24), wood)).position.y = 0.59;

  // Pumpkin patchwork cap.
  const cap = add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 20, 12),
      clothMaterial({ base: '#e07a2b', accent: '#7a3412', cell: 10, border: '#fbe1b5' }),
    ),
  );
  cap.scale.set(1, 0.62, 1);
  cap.position.y = 0.72;
  for (let i = 0; i < 6; i++) {
    const rib = add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 4, 24, Math.PI), plain('#a4501d')));
    rib.position.y = 0.72;
    rib.scale.set(1, 0.62, 1);
    rib.rotation.y = (i / 6) * Math.PI;
  }
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.08, 8), plain('#4f6b2e'))).position.y = 0.87;

  // Embroidered straight eyes on the front of the spool.
  for (const x of [-0.055, 0.055]) {
    const eye = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), plain('#2a1a14')));
    eye.position.set(x, 0.49, 0.152);
  }

  // Tool bag on the side, strap across the spool (spool stays visible).
  const bag = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.07), plain('#6b4428')));
  bag.position.set(-0.17, 0.27, 0.06);
  const strap = add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.01, 4, 24, Math.PI * 0.9), plain('#5a3820')));
  strap.position.set(0, 0.38, 0);
  strap.rotation.set(Math.PI / 2, 0.5, 0.6);

  // Mustard flat shoes (animated separately).
  const shoe = plain('#d6a52c');
  const footL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), shoe);
  const footR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), shoe);
  footL.castShadow = footR.castShadow = true;
  footL.position.set(0.02, 0.04, 0.07);
  footR.position.set(0.02, 0.04, -0.07);
  root.add(footL, footR);

  return { root, body, footL, footR, height: 0.9 };
}
