import * as THREE from 'three';
import { PATCH_BOARD } from '../game/progress';
import type { LevelData } from '../level/types';
import { buildAlleyDoor, buildDropLadder, buildHallWay, buildRoof } from './sideRoutes';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, brass, clothMaterial, patchworkTexture, plain, quiltTexture, ropeTexture } from './fabric';

/**
 * Placeholder art, sized to the level data. Codex's GLB assets replace these
 * (see public/assets/README.md); gameplay never reads positions from here.
 */

/** A flat text plate (canvas texture, transparent background), `width` wide in world units. */
export function textLabel(text: string, width: number, color = '#3a2a1c'): THREE.Mesh {
  const canvas = document.createElement('canvas');
  const h = 64;
  const ctx = canvas.getContext('2d')!;
  const font = `bold ${h * 0.62}px 'Microsoft JhengHei', 'PingFang TC', 'Noto Sans TC', sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width + h * 0.4);
  canvas.height = h;
  ctx.font = font; // resizing the canvas resets the context
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, (width * h) / canvas.width), mat);
}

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
  /** Exit gate door: panel rolls up toward its top edge (levels with an exit gate). */
  doorPanel?: THREE.Object3D;
  doorRoll?: THREE.Object3D;
  /** Level 1: touch latch ring. */
  latchRing?: THREE.Object3D;
  /** Level 2 props. */
  rack?: THREE.Object3D;
  pulley?: THREE.Object3D;
  rackRope?: THREE.Line;
  checkPawl?: THREE.Object3D;
  doorBar?: THREE.Object3D;
  sample?: THREE.Object3D;
  /** Level 4: delivery cart and basket on the rear lane. */
  cart?: THREE.Object3D;
  basket?: THREE.Object3D;
  /** Level 2: the cart that tries a few steps when the back door opens. */
  trialCart?: THREE.Object3D;
  /** 補丁匠, the spool they put on the rack (level 2), the station sign's cells (level 4). */
  patcher?: THREE.Object3D;
  patcherSpool?: THREE.Object3D;
  signCells?: { id: string; mesh: THREE.Mesh }[];
  /** Level 5: body-line handle, check wheel and pawl, raft (with winder and rails), gate, basket, bell, drive rope. */
  reelHandle?: THREE.Object3D;
  reelWheel?: THREE.Object3D;
  reelPawl?: THREE.Object3D;
  raft?: THREE.Object3D;
  raftWinder?: THREE.Object3D;
  raftRails?: THREE.Object3D;
  ferryGate?: THREE.Object3D;
  ferryBasket?: THREE.Object3D;
  ferryBell?: THREE.Object3D;
  /** The far bank's bell: stays until the props GLB has a `ferry_bell_far` node (H01 §18.34). */
  ferryBellFar?: THREE.Object3D;
  driveRope?: THREE.Line;
  /** Level 6: bellows, the baffle hiding the guide post, the outer cloth layer, the gap between layers, the line snag mark. */
  dyeBellows?: THREE.Object3D;
  /** The bellows' pleated body (scaled per tooth); dye_pleats copies it. */
  dyePleats?: THREE.Object3D;
  dyeBaffle?: THREE.Object3D;
  dyeOuter?: THREE.Object3D;
  dyeGap?: THREE.Object3D;
  /** Return ladders, in level order (level 8 shows one only after a stage: reelView.ts). */
  ladders: THREE.Object3D[];
  /** Body-line handle, check wheel and pawl of each stage (level 8 has three; others one). */
  reelStages: { handle: THREE.Object3D; wheel: THREE.Object3D; pawl: THREE.Object3D }[];
  /** Level 8: the two half-windows (left rises, right comes down) and the residents' white line. */
  halfWindows?: { left: THREE.Object3D; right: THREE.Object3D; white: THREE.Object3D };
  /** Level 8 ending: the passing cart and raft (under), and the front-side set shown after the flip. */
  flipEnding?: {
    cart: THREE.Object3D;
    raft: THREE.Object3D;
    front: THREE.Object3D;
    child: THREE.Object3D;
    patch: THREE.Object3D;
    yarn: THREE.Object3D;
  };
  /** Level 7 sorting disc: pointer (turns with the reel), outlet icons in its window, the basket. */
  sorterPointer?: THREE.Object3D;
  sorterIcons?: { bag: THREE.Object3D; window: THREE.Object3D };
  sorterBasket?: THREE.Object3D;
  /** Exploration critter (moved by critter.ts along its spots). */
  critter?: THREE.Object3D;
  /** Placeholder parts no model replaces yet (patcher, sign, trial cart, rolled door): kept when models load. */
  extras: THREE.Object3D[];
  /** Level 3 on: per toggle, the moving part and an optional second part (see mechanisms.ts). */
  toggles: Record<string, { main: THREE.Object3D; extra?: THREE.Object3D }>;
  /** Text labels drawn on ✦ finds (look.label), by toggle id. */
  curioLabels: Record<string, THREE.Mesh>;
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
  const wood = plain(PALETTE.wood);

  // Terrain from the level's solids.
  for (const b of L.solids) {
    const w = b.maxX - b.minX;
    const cx = (b.minX + b.maxX) / 2;
    if (b.style === 'roof') continue; // sideRoutes.ts
    if (b.style === 'bank' || b.style === 'platform') {
      const h = b.top - 0.08 - b.bottom;
      root.add(box(w, h, depth, indigo, cx, b.bottom + h / 2, zMid));
      root.add(box(w + 0.06, 0.1, depth + 0.06, felt, cx, b.top - 0.05, zMid));
      root.add(stitchLine(new THREE.Vector3(b.minX + 0.1, b.top - 0.1, zf), new THREE.Vector3(b.maxX - 0.1, b.top - 0.1, zf)));
      if (b.style === 'bank') {
        // Corner stitches down the inner edges.
        for (const edge of [b.minX, b.maxX]) {
          if (Math.abs(edge) > 6) continue;
          // Skip edges hidden by a taller neighbour (e.g. a step against the alley).
          const hidden = L.solids.some(
            (o) => o !== b && (o.minX === edge || o.maxX === edge) && o.top > lowestTop + 0.2 && o.bottom < b.top,
          );
          if (hidden) continue;
          root.add(stitchLine(new THREE.Vector3(edge, b.top - 0.25, zf), new THREE.Vector3(edge, lowestTop + 0.1, zf)));
        }
      } else {
        // Double stitch marks a standable thick edge; posts behind the play plane hold it up.
        root.add(stitchLine(new THREE.Vector3(b.minX + 0.1, b.bottom + 0.06, zf), new THREE.Vector3(b.maxX - 0.1, b.bottom + 0.06, zf)));
        for (const x of [b.minX + 0.3, cx, b.maxX - 0.3]) {
          root.add(box(0.12, b.bottom - lowestTop, 0.12, honey, x, (b.bottom + lowestTop) / 2, back + 0.2));
        }
      }
    } else if (b.style === 'wood') {
      // Wooden rack / stairs: honey planks with a darker tread.
      const h = b.top - 0.06 - b.bottom;
      root.add(box(w, h, depth * 0.8, honey, cx, b.bottom + h / 2, zMid));
      root.add(box(w + 0.02, 0.06, depth * 0.8 + 0.04, wood, cx, b.top - 0.03, zMid));
    } else if (b.style === 'water') {
      // River with a catch cloth (接落布) stretched just above the water.
      const h = b.top - b.bottom;
      root.add(box(w, h - 0.08, depth, plain('#2b4f6e', { roughness: 0.35 }), cx, b.bottom + (h - 0.08) / 2, zMid));
      const net = new THREE.Mesh(
        new THREE.PlaneGeometry(w, depth),
        clothMaterial({ base: '#d9c7a3', accent: '#8a6a3e', cell: 6, border: PALETTE.thread, repeat: [4, 2] }),
      );
      net.rotation.x = -Math.PI / 2;
      net.position.set(cx, b.top - 0.01, zMid);
      net.receiveShadow = true;
      root.add(net);
    } else if (b.style === 'dye') {
      // Dye vat: indigo-violet dye with a lighter scum line along the front.
      const h = b.top - b.bottom;
      root.add(box(w, h - 0.06, depth, plain('#3a2f63', { roughness: 0.3 }), cx, b.bottom + (h - 0.06) / 2, zMid));
      root.add(box(w, 0.06, depth, plain('#5a4a8e', { roughness: 0.2 }), cx, b.top - 0.03, zMid));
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

  // The cover: hinged at the lip, hiding the low eyelet behind it (levels without one keep an empty pivot).
  const flapPivot = new THREE.Group();
  const coverCords: THREE.Object3D[] = [];
  const F = L.cover;
  if (F) {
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
  let doorPanel: THREE.Object3D | undefined;
  let doorRoll: THREE.Object3D | undefined;
  if (G) {
    const gw = G.maxX - G.minX;
    const gh = G.top - G.bottom;
    const gx = (G.minX + G.maxX) / 2;
    root.add(box(0.1, gh + 0.1, 0.16, wood, G.minX - 0.05, G.bottom + gh / 2, -0.25));
    root.add(box(0.1, gh + 0.1, 0.16, wood, G.maxX + 0.05, G.bottom + gh / 2, -0.25));
    root.add(box(gw + 0.28, 0.12, 0.2, wood, gx, G.top + 0.06, -0.25));
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(gw + 0.04, gh),
      clothMaterial({ base: PALETTE.door, accent: '#f2c08c', cell: 6, border: PALETTE.thread, repeat: [1, 2] }),
    );
    panel.geometry.translate(0, -gh / 2, 0);
    panel.position.set(gx, G.top, -0.22);
    panel.castShadow = true;
    doorPanel = prop(panel);
    doorRoll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, gw + 0.08, 12),
      clothMaterial({ base: PALETTE.door, accent: '#f2c08c' }),
    );
    doorRoll.rotation.z = Math.PI / 2;
    doorRoll.position.set(gx, G.top - 0.02, -0.18);
    doorRoll.visible = false;
    prop(doorRoll);
  }

  const handles: SceneryHandles = {
    root, upperEyelet, lowerEyelet, flapPivot, coverCords, rootStitch, doorPanel, doorRoll, latchRing, props,
    toggles: {},
    curioLabels: {},
    reelStages: [],
    ladders: [],
    extras: doorRoll ? [doorRoll] : [],
  };

  const roof = buildRoof(L);
  if (roof) handles.extras.push(prop(roof));
  // A hall's open way in has no door of its own to turn (level 7).
  if (L.backLayer?.kind === 'hall') handles.extras.push(prop(buildHallWay(L.backLayer.portal)));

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
    // Support: hang from the deck above the pulley if there is one, else a post up from the eyelet's height.
    const deck = L.solids.find((b) => R.pulley.x >= b.minX && R.pulley.x <= b.maxX && b.bottom > R.pulley.y);
    const y0 = deck ? deck.bottom : L.eyelets.upper.y;
    const y1 = R.pulley.y + (deck ? 0 : 0.3);
    root.add(box(0.1, Math.abs(y1 - y0), 0.1, wood, R.pulley.x, (y0 + y1) / 2, R.pulley.z - 0.12));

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
    const bar = box(0.9, 0.08, 0.1, honey, (B.x + (G?.minX ?? B.x)) / 2 + 0.2, B.y + 0.62, -0.18);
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

  if (L.noBridge) rootStitch.visible = upperEyelet.visible = lowerEyelet.visible = false;
  buildDecor(L, root, honey, wood);
  buildReel(L, handles, prop, root, honey, wood);
  buildDelivery(L, handles, prop, root, honey, wood);
  buildPatcher(L, handles, prop, honey, wood);
  buildToggles(L, handles, prop, honey, wood);
  if (L.critter) {
    // 線團鼠 critter: a felt body, two round ears, a red thread tail, the yarn ball on its back
    // (critter.ts scales the ball with the pieces found, like the model's yarn_pack).
    const c = new THREE.Group();
    const felt = clothMaterial({ base: '#b9a58a', accent: '#7d6a52', cell: 3 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), felt);
    body.scale.set(1.4, 0.85, 1);
    body.position.y = 0.1;
    c.add(body);
    for (const dz of [-0.06, 0.06]) {
      const ear = new THREE.Mesh(new THREE.CircleGeometry(0.05, 12), plain('#d9a3a0', { side: THREE.DoubleSide }));
      ear.position.set(0.1, 0.2, dz);
      c.add(ear);
    }
    c.add(box(0.03, 0.03, 0.03, plain('#2a2433'), 0.17, 0.13, 0.05));
    c.add(cord([[-0.16, 0.08, 0], [-0.28, 0.14, 0], [-0.36, 0.06, 0]], PALETTE.thread));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), plain('#b5452f', { roughness: 0.9 }));
    ball.position.set(-0.04, 0.24, 0);
    ball.name = 'yarn_ball';
    c.add(ball);
    const s0 = L.critter.spots[0];
    c.position.set(s0.x, s0.y, L.critter.z);
    // Kept over a loaded set until a GLB node with this name replaces it (view.ts).
    c.userData.glbName = 'critter';
    handles.critter = prop(c);
    handles.extras.push(c);
  }
  return handles;
}

/** Level 3 on: background props (drying lines, a house doorframe, a window, an old track). */
function buildDecor(L: LevelData, root: THREE.Group, honey: THREE.Material, wood: THREE.Material): void {
  const pins = ['#c35b3c', '#e7c66b', '#6e7536', '#8fa0d8'];
  for (const d of L.decor ?? []) {
    if (d.kind === 'drying-line') {
      const l = d.x - d.w / 2;
      const r = d.x + d.w / 2;
      const groundAt = (x: number) =>
        Math.max(...L.solids.filter((b) => x >= b.minX && x <= b.maxX).map((b) => b.top), 0);
      for (const x of [l, r]) {
        const g = groundAt(x);
        root.add(box(0.07, d.y - g + 0.1, 0.07, wood, x, (d.y + g) / 2 + 0.05, d.z));
      }
      root.add(cord([[l, d.y, d.z], [d.x, d.y - 0.08, d.z], [r, d.y, d.z]], '#f6e3b8'));
      // A few small cloths pegged on the line (static).
      const n = Math.max(1, Math.floor(d.w / 0.9));
      for (let i = 0; i < n; i++) {
        const x = l + ((i + 0.5) * d.w) / n;
        const c = new THREE.Mesh(
          new THREE.PlaneGeometry(0.34, 0.42),
          clothMaterial({ base: pins[i % pins.length], accent: '#f0e2c0', cell: 4 }, { side: THREE.DoubleSide }),
        );
        c.position.set(x, d.y - 0.29, d.z + 0.02);
        c.rotation.z = (i % 2 ? 1 : -1) * 0.04;
        root.add(c);
      }
    } else if (d.kind === 'doorframe') {
      const l = d.x - d.w / 2;
      const r = d.x + d.w / 2;
      root.add(box(0.09, d.h, 0.12, wood, l, d.y + d.h / 2, d.z));
      root.add(box(0.09, d.h, 0.12, wood, r, d.y + d.h / 2, d.z));
      root.add(box(d.w + 0.2, 0.1, 0.14, wood, d.x, d.y + d.h + 0.05, d.z));
      const door = new THREE.Mesh(
        new THREE.PlaneGeometry(d.w - 0.1, d.h - 0.05),
        clothMaterial({ base: PALETTE.door, accent: '#f2c08c', cell: 6, border: PALETTE.thread }),
      );
      door.position.set(d.x, d.y + (d.h - 0.05) / 2, d.z - 0.03);
      root.add(door);
    } else if (d.kind === 'window') {
      root.add(box(d.w + 0.12, d.h + 0.12, 0.06, wood, d.x, d.y, d.z - 0.02));
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(d.w, d.h),
        new THREE.MeshStandardMaterial({ color: '#f6d58a', emissive: '#c98a2e', emissiveIntensity: 0.6, roughness: 0.5 }),
      );
      glass.position.set(d.x, d.y, d.z + 0.02);
      root.add(glass);
      root.add(box(0.04, d.h, 0.03, wood, d.x, d.y, d.z + 0.04));
      root.add(box(d.w, 0.04, 0.03, wood, d.x, d.y, d.z + 0.04));
      // The neighbour's patch, sewn under the sill.
      const patch = new THREE.Mesh(
        new THREE.PlaneGeometry(0.3, 0.24),
        clothMaterial({ base: '#b9824a', accent: '#5f3b14', cell: 4, border: PALETTE.thread }),
      );
      patch.position.set(d.x + d.w / 2 + 0.25, d.y - d.h / 2 + 0.05, d.z + 0.02);
      root.add(patch);
    } else if (d.kind === 'track') {
      for (const dz of [-0.12, 0.12]) root.add(box(d.w, 0.03, 0.04, plain('#7d7f86', { metalness: 0.4 }), d.x, d.y + 0.015, d.z + dz));
      const n = Math.floor(d.w / 0.35);
      for (let i = 0; i < n; i++) root.add(box(0.07, 0.02, 0.36, honey, d.x - d.w / 2 + (i + 0.5) * (d.w / n), d.y + 0.005, d.z));
    }
  }
}

/** Level 5: return ladder, body-line handle, foot pad, check wheel, raft, gate, basket, bell. */
function buildReel(
  L: LevelData,
  handles: SceneryHandles,
  prop: <T extends THREE.Object3D>(o: T) => T,
  root: THREE.Group,
  honey: THREE.Material,
  wood: THREE.Material,
): void {
  for (const l of L.ladders ?? []) {
    // Two rails against the bank wall and rungs every 0.25.
    const h = l.top.y - l.y + 0.3;
    const lx = l.x - l.dir * 0.06; // against the wall, on the side you walk in from
    const ladder = new THREE.Group();
    for (const dz of [-0.2, 0.2]) ladder.add(box(0.06, h, 0.06, wood, lx, l.y + h / 2, 0.35 + dz));
    for (let y = l.y + 0.2; y < l.top.y; y += 0.25) ladder.add(box(0.05, 0.04, 0.46, honey, lx, y, 0.35));
    root.add(ladder);
    handles.ladders.push(ladder);
  }
  const R = L.reel;
  if (!R) return;


  // Level 8 draws one handle, pad and check per body-line stage; other levels have one.
  for (const R of L.reelStages ?? [L.reel!]) {
    // 木梭拉柄: a post with a forked shuttle head (shape, not only colour: the fork).
    const handle = new THREE.Group();
    handle.position.set(R.handle.x, R.handle.y, 0.15);
    handle.add(box(0.08, R.handleAt.y - R.handle.y - 0.05, 0.08, wood, 0, (R.handleAt.y - R.handle.y - 0.05) / 2, 0));
    const shuttle = box(0.3, 0.08, 0.1, honey, 0, R.handleAt.y - R.handle.y, 0);
    handle.add(shuttle);
    for (const dx of [-0.17, 0.17]) handle.add(box(0.05, 0.12, 0.06, honey, dx, R.handleAt.y - R.handle.y + 0.06, 0));
    prop(handle);

    // 白針腳墊: a cream mat with a white running stitch round its edge (level 7: one on each side).
    for (const pad of R.padBack ? [R.pad, R.padBack] : [R.pad]) {
      const pw = pad.maxX - pad.minX;
      const pcx = (pad.minX + pad.maxX) / 2;
      root.add(box(pw, 0.03, 0.9, clothMaterial({ base: '#efe6d2', accent: '#c9b893', cell: 4 }), pcx, pad.y + 0.015, 0.1));
      for (const z of [-0.33, 0.53])
        root.add(stitchLine(new THREE.Vector3(pad.minX + 0.06, pad.y + 0.04, z), new THREE.Vector3(pad.maxX - 0.06, pad.y + 0.04, z), 0.08, 0.05, '#ffffff'));
    }

    // 止回扣: a toothed wheel (turns with the reel) and a pawl that drops into it when latched.
    const check = new THREE.Group();
    check.position.set(R.check.x, R.check.y, -0.25);
    check.add(box(0.1, 0.5, 0.1, wood, 0.22, 0.25, 0));
    const wheel = new THREE.Group();
    wheel.position.set(0, 0.42, 0.06);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), honey);
    disc.rotation.x = Math.PI / 2;
    wheel.add(disc);
    for (let i = 0; i < 8; i++) {
      const tooth = box(0.07, 0.07, 0.06, wood, Math.cos((i * Math.PI) / 4) * 0.19, Math.sin((i * Math.PI) / 4) * 0.19, 0);
      tooth.rotation.z = (i * Math.PI) / 4;
      wheel.add(tooth);
    }
    check.add(wheel);
    const pawl = new THREE.Group();
    pawl.position.set(0.22, 0.62, 0.08);
    pawl.add(box(0.2, 0.05, 0.05, brass(), -0.1, 0, 0));
    pawl.rotation.z = -0.5;
    check.add(pawl);
    prop(check);
    if (R.finale) check.visible = false; // the last stage has no check
    handles.reelStages.push({ handle, wheel, pawl });

    // Level 6 導線柱: a post whose top has a notch (shape, not only colour), hidden behind a baffle.
    const P = R.post;
    if (P) {
      const post = new THREE.Group();
      post.position.set(P.at.x, P.spot.y, 0.1);
      const ph = P.at.y - P.spot.y;
      post.add(box(0.1, ph - 0.06, 0.1, wood, 0, (ph - 0.06) / 2, 0));
      for (const dx of [-0.05, 0.05]) post.add(box(0.03, 0.12, 0.1, brass(), dx, ph, 0));
      prop(post);
    }
  }
  const first = handles.reelStages[0];
  handles.reelHandle = first.handle;
  handles.reelWheel = first.wheel;
  handles.reelPawl = first.pawl;

  const D = L.dye;
  if (D) {
    // Baffle: a plank screen in front of the post; lies back flat into the depth (rotation.x)
    // once the lever is pulled, so it never covers the player (H01 §15.11 B).
    const baffle = new THREE.Group();
    baffle.position.set(D.baffle.x - 0.35, D.baffle.y, 0.45);
    for (const dx of [0.1, 0.35, 0.6]) baffle.add(box(0.22, 1.4, 0.05, wood, dx, 0.7, 0));
    baffle.add(box(0.75, 0.08, 0.07, honey, 0.35, 1.1, 0));
    handles.dyeBaffle = prop(baffle);

    // Bellows: two boards and a pleated cloth body; squeezes with each tooth.
    const bellows = new THREE.Group();
    bellows.position.set(D.bellows.x, D.bellows.y, -0.4);
    bellows.add(box(0.55, 0.06, 0.6, honey, 0, 0.05, 0));
    const body = new THREE.Group();
    body.add(box(0.5, 0.5, 0.55, clothMaterial({ base: '#6b4f8a', accent: '#2f2346', cell: 3 }), 0, 0.33, 0));
    body.add(box(0.55, 0.06, 0.6, honey, 0, 0.6, 0));
    bellows.add(body);
    handles.dyeBellows = prop(bellows);
    handles.dyePleats = body;

    // Outer cloth layer in front of the lining (the cover): hinged at the top, billows out at tooth 1.
    const o = D.outer;
    const outer = new THREE.Group();
    outer.position.set((o.minX + o.maxX) / 2, o.top, o.z);
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(o.maxX - o.minX, o.top - o.bottom, 1, 6),
      clothMaterial({ base: '#7a3b5a', accent: '#3a2f63', cell: 6, border: PALETTE.thread }, { side: THREE.DoubleSide }),
    );
    sheet.position.y = -(o.top - o.bottom) / 2;
    outer.add(sheet);
    handles.dyeOuter = prop(outer);

    // The return-postage stamp printed on the lining, seen once the outer layer lifts.
    const stamp = box(0.26, 0.26, 0.01, plain('#a8752a'), D.stamp.x, D.stamp.y, o.z - 0.03);
    stamp.add(box(0.16, 0.16, 0.01, plain('#efe6d2'), 0, 0, 0.006));
    prop(stamp);

    // Dark gap between the layers at tooth 2 (the lining pulled away from the outer cloth).
    const gap = box(0.05, o.top - o.bottom - 0.1, 0.04, plain('#1d1430'), o.minX - 0.02, (o.top + o.bottom) / 2, o.z - 0.02);
    gap.visible = false;
    handles.dyeGap = prop(gap);
  }

  const SO = L.sorter;
  if (SO) {
    // 分揀盤: a big wheel on the back wall with a pointer; up-left chute to the empty-mailbag rack
    // (upper outlet), down-right chute toward the crooked-window door (lower outlet).
    const d = SO.disc;
    const disc = new THREE.Group();
    disc.position.set(d.x, d.y, d.z);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 28), honey);
    face.rotation.x = Math.PI / 2;
    disc.add(face);
    disc.add(box(0.12, 0.12, 0.1, wood, 0, 0, 0.06));
    const pointer = new THREE.Group();
    pointer.position.z = 0.08;
    pointer.add(box(0.07, 0.45, 0.04, plain('#8e3423'), 0, 0.22, 0));
    disc.add(pointer);
    // Window above the disc: shows where the pointer leads (shape, not only colour).
    disc.add(box(0.5, 0.36, 0.04, wood, 0, 0.82, 0));
    const bag = new THREE.Group();
    bag.add(box(0.22, 0.2, 0.03, plain('#c9a46a'), 0, 0.8, 0.03));
    bag.add(box(0.08, 0.05, 0.03, plain('#7a4a1c'), 0, 0.93, 0.03));
    const win = new THREE.Group();
    for (const [w, h, x, y] of [[0.26, 0.04, 0, 0.94], [0.26, 0.04, 0, 0.66], [0.04, 0.28, -0.11, 0.8], [0.04, 0.28, 0.11, 0.8], [0.03, 0.26, 0, 0.8]])
      win.add(box(w, h, 0.03, plain('#c35b3c'), x, y, 0.03));
    win.rotation.z = 0.12; // crooked window
    bag.visible = win.visible = false;
    disc.add(bag, win);
    prop(disc);
    handles.sorterPointer = pointer;
    handles.sorterIcons = { bag, window: win };

    // Chutes (static): upper outlet to the mailbag rack, lower outlet toward the door.
    const chute = (ax: number, ay: number, bx: number, by: number, z: number) => {
      const len = Math.hypot(bx - ax, by - ay);
      const c = box(len, 0.08, 0.3, wood, (ax + bx) / 2, (ay + by) / 2, z);
      c.rotation.z = Math.atan2(by - ay, bx - ax);
      root.add(c);
    };
    chute(d.x - 0.4, d.y + 0.35, d.x - 1.3, d.y + 1.0, d.z - 0.05);
    chute(d.x + 0.4, d.y - 0.35, SO.door.x - 0.4, SO.door.y + 0.35, d.z + 0.2);
    // Empty-mailbag rack at the end of the upper outlet.
    const rack = new THREE.Group();
    rack.position.set(d.x - 1.5, d.y + 1.0, d.z - 0.1);
    rack.add(box(0.6, 0.05, 0.3, wood, 0, 0, 0));
    for (const dx of [-0.18, 0.02, 0.2]) rack.add(box(0.16, 0.22, 0.14, plain('#c9a46a'), dx, 0.13, 0));
    root.add(rack);

    // Tray on the right platform, and the basket (window corner draped on its rim).
    root.add(box(0.5, 0.05, 0.4, wood, SO.tray.x, SO.tray.y + 0.025, -0.55));
    const basket = new THREE.Group();
    basket.add(box(0.4, 0.24, 0.32, clothMaterial({ base: '#c9a46a', accent: '#7a4a1c', cell: 3 }), 0, 0.12, 0));
    const corner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.2),
      clothMaterial({ base: '#efe6d2', accent: '#5f6b33', cell: 4, border: '#8e3423' }, { side: THREE.DoubleSide }),
    );
    corner.position.set(0.12, 0.2, 0.17);
    corner.rotation.z = -0.3;
    basket.add(corner);
    basket.position.set(SO.tray.x, SO.tray.y + 0.05, -0.55);
    handles.sorterBasket = prop(basket);
  }

  const HW = L.halfWindows;
  if (HW) {
    // 半扇窗: two halves of the crooked window, each a frame with a cross bar and a patch of glass cloth.
    const half = (x: number, y: number, mirror: number) => {
      const g = new THREE.Group();
      g.position.set(x, y, HW.z);
      const { width: w, height: h } = HW;
      g.add(box(w, h, 0.03, clothMaterial({ base: '#9fc7c0', accent: '#5f6b33', cell: 4 }), 0, 0, 0));
      for (const [bw, bh, bx, by] of [[w, 0.05, 0, h / 2], [w, 0.05, 0, -h / 2], [0.05, h, (-mirror * w) / 2, 0], [w, 0.04, 0, 0]])
        g.add(box(bw, bh, 0.05, wood, bx, by, 0.02));
      g.rotation.z = 0.06 * mirror; // crooked, like the corner on the basket
      return prop(g);
    };
    const left = half(HW.left.x, HW.left.fromY, -1);
    const right = half(HW.right.x, HW.right.fromY, 1);
    // White line: a thin box stretched from `from` toward `to` as the residents sew (scale.x 0 → 1).
    const W = HW.white;
    const len = Math.hypot(W.to.x - W.from.x, W.to.y - W.from.y);
    const white = new THREE.Group();
    white.position.set(W.from.x, W.from.y, W.z);
    white.rotation.z = Math.atan2(W.to.y - W.from.y, W.to.x - W.from.x);
    white.add(box(len, 0.035, 0.035, plain('#fbf6ea', { emissive: '#ffffff', emissiveIntensity: 0.25 }), len / 2, 0, 0));
    white.scale.x = 0.001;
    handles.halfWindows = { left, right, white: prop(white) };
  }

  const FE = L.flipEnding;
  if (FE) {
    // Under: the delivery cart with a basket (upper lane) and the empty raft with a new spool (lower).
    const cart = new THREE.Group();
    cart.add(box(0.55, 0.22, 0.38, wood, 0, 0.16, 0));
    cart.add(box(0.36, 0.2, 0.3, clothMaterial({ base: '#d9c7a3', accent: '#8e3423', cell: 4 }), 0, 0.37, 0));
    for (const x of [-0.18, 0.18]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 14), plain('#5b3a22'));
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(x, 0.05, 0);
      cart.add(wheel);
    }
    cart.position.set(FE.cart.fromX, FE.cart.y, FE.cart.z);
    const raft = new THREE.Group();
    raft.add(box(0.85, 0.08, 0.5, honey, 0, 0.04, 0));
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 16), plain('#c0392b'));
    spool.rotation.x = Math.PI / 2;
    spool.position.set(0, 0.2, 0);
    raft.add(spool);
    raft.position.set(FE.raft.fromX, FE.raft.y, FE.raft.z);

    // Front: level 1's bridge (a cloth strip), its rail, the child, the window corner, the yarn-ball mouse.
    const front = new THREE.Group();
    front.visible = false;
    const B = FE.bridge;
    const bw = B.toX - B.fromX;
    const bcx = (B.fromX + B.toX) / 2;
    front.add(box(bw, 0.05, 0.9, clothMaterial({ base: '#c9a46a', accent: '#8e3423', cell: 5, border: PALETTE.thread }), bcx, B.y - 0.025, 0));
    for (const x of [B.fromX + 0.15, bcx, B.toX - 0.15]) front.add(box(0.05, B.railY - B.y, 0.05, wood, x, (B.y + B.railY) / 2, -0.32));
    front.add(box(bw, 0.04, 0.05, wood, bcx, B.railY, -0.32));
    const child = new THREE.Group();
    child.add(box(0.2, 0.3, 0.16, plain('#6e7536'), 0, 0.15, 0));
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), plain('#e8c9a0'));
    head.position.y = 0.4;
    child.add(head);
    child.position.set(FE.child.fromX, FE.child.y, FE.child.z);
    front.add(child);
    // The mended corner: the same crooked window colours as the half-windows.
    const patch = box(0.18, 0.14, 0.02, clothMaterial({ base: '#9fc7c0', accent: '#5f6b33', cell: 4 }), FE.child.toX, B.railY - 0.08, -0.29);
    patch.rotation.z = 0.08;
    patch.visible = false;
    front.add(patch);
    // Yarn-ball mouse (H01 §15.5): a red ball with a felt body until the companion model is bound.
    const yarn = new THREE.Group();
    yarn.add(box(0.2, 0.1, 0.1, plain(PALETTE.felt), 0, 0.05, 0));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), plain('#c0392b'));
    ball.position.set(-0.04, 0.16, 0);
    yarn.add(ball);
    yarn.position.set(FE.yarn.from.x, FE.yarn.from.y, 0.05);
    front.add(yarn);
    handles.flipEnding = { cart: prop(cart), raft: prop(raft), front: prop(front), child, patch, yarn };
  }

  const F = L.ferry;
  if (!F) return;
  // Raft: planks, a clockwork winder in the middle, rails that rise while it rides.
  const raft = new THREE.Group();
  raft.position.set(F.xs[0], F.top, 0);
  const deck = box(F.width, F.thickness, 1.1, honey, 0, -F.thickness / 2, 0.05);
  raft.add(deck);
  for (let i = 0; i < 5; i++) raft.add(box(0.02, 0.01, 1.1, wood, -F.width / 2 + (i + 0.5) * (F.width / 5), 0.003, 0.05));
  const winder = new THREE.Group();
  winder.position.set(0, 0.35, -0.4);
  winder.add(box(0.08, 0.35, 0.08, wood, 0, -0.17, 0));
  const crank = new THREE.Group();
  crank.add(box(0.28, 0.05, 0.05, brass(), 0.12, 0, 0.06));
  crank.add(box(0.05, 0.12, 0.05, brass(), 0.25, 0.05, 0.06));
  winder.add(crank);
  raft.add(winder);
  const rails = new THREE.Group();
  for (const dx of [-F.width / 2, F.width / 2]) {
    rails.add(box(0.06, 0.8, 0.06, wood, dx, 0.4, -0.4));
    rails.add(box(0.06, 0.8, 0.06, wood, dx, 0.4, 0.5));
    rails.add(box(0.06, 0.06, 0.96, honey, dx, 0.78, 0.05));
  }
  rails.visible = false;
  raft.add(rails);
  handles.raft = prop(raft);
  handles.raftWinder = crank;
  handles.raftRails = rails;

  // Near-bank short gate: a slatted panel that drops into the bank when open.
  const G = F.gate;
  const gate = new THREE.Group();
  gate.position.set((G.minX + G.maxX) / 2, G.bottom, 0.05);
  const gh = G.top - G.bottom;
  for (const dz of [-0.35, 0, 0.35]) gate.add(box(0.06, gh, 0.08, wood, 0, gh / 2, dz));
  for (const y of [0.2, 0.55]) gate.add(box(0.06, 0.06, 0.8, honey, 0, y, 0));
  handles.ferryGate = prop(gate);

  // Basket (shared look with the plaza basket) with the half-window corner draped on its rim.
  const basket = new THREE.Group();
  basket.add(box(0.4, 0.24, 0.32, clothMaterial({ base: '#c9a46a', accent: '#7a4a1c', cell: 3 }), 0, 0.12, 0));
  const corner = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.2),
    clothMaterial({ base: '#efe6d2', accent: '#5f6b33', cell: 4, border: '#8e3423' }, { side: THREE.DoubleSide }),
  );
  corner.position.set(0.12, 0.2, 0.17);
  corner.rotation.z = -0.3;
  basket.add(corner);
  basket.position.set(F.basketAt.x, F.basketAt.y, -0.1);
  handles.ferryBasket = prop(basket);

  // Recall bells, each on a post; the near one's arm points at the river, the far one's too.
  const bellPost = (x: number, y: number, arm: 1 | -1) => {
    const bell = new THREE.Group();
    bell.position.set(x, y, -0.45);
    bell.add(box(0.07, 0.95, 0.07, wood, 0, 0.47, 0));
    bell.add(box(0.3, 0.05, 0.05, wood, 0.12 * arm, 0.92, 0));
    const cup = new THREE.Group();
    cup.position.set(0.24 * arm, 0.9, 0);
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.14, 14, 1, true), brass());
    shell.position.y = -0.09;
    cup.add(shell);
    bell.add(cup);
    prop(bell);
    return { bell, cup };
  };
  handles.ferryBell = bellPost(F.bell.x, F.bell.y, 1).cup;
  const far = bellPost(F.bellFar.x, F.bellFar.y, -1);
  handles.ferryBellFar = far.cup;
  far.bell.userData.glbName = 'ferry_bell_far';
  handles.extras.push(far.bell);

  // Fixed drive rope from the handle to the raft (not part of the body line's length).
  handles.driveRope = prop(cord([[0, 0, 0], [0, 0, 0], [0, 0, 0]], '#e9c58a'));
}

/** 木製送布自動機: a wooden box on four wheels with a cam on top (levels 2 and 4). */
function makeCart(honey: THREE.Material, wood: THREE.Material): THREE.Group {
  const cart = new THREE.Group();
  cart.add(box(0.62, 0.26, 0.42, honey, 0, 0.21, 0));
  for (const dx of [-0.2, 0.2])
    for (const dz of [-0.2, 0.2]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 14), wood);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(dx, 0.08, dz);
      cart.add(wheel);
    }
  const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), brass());
  cam.rotation.x = Math.PI / 2;
  cam.position.set(-0.22, 0.4, 0.22);
  cart.add(cam);
  return cart;
}

/** 補丁匠: dark red cotton smock, burlap head, a brass thimble cap, a tape measure over the shoulder. */
function makePatcher(): THREE.Group {
  const g = new THREE.Group();
  const smock = clothMaterial({ base: '#a8453a', accent: '#5a1f18', cell: 5 });
  const burlap = clothMaterial({ base: '#d2b383', accent: '#8a6a3e', cell: 4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.55, 16), smock);
  body.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), burlap);
  head.position.y = 0.72;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.12, 14), brass());
  cap.position.y = 0.9;
  const tape = box(0.04, 0.5, 0.02, plain('#e7c66b'), 0.12, 0.42, 0.17);
  tape.rotation.z = 0.5;
  for (const x of [-0.05, 0.05]) {
    const eye = box(0.02, 0.05, 0.01, plain('#3a1c10'), x, 0.74, 0.155);
    g.add(eye);
  }
  for (const m of [body, head, cap]) m.castShadow = true;
  g.add(body, head, cap, tape);
  return g;
}

/** Level 2 & 4: the patcher, the spool for the rack, the new station sign. */
function buildPatcher(
  L: LevelData,
  handles: SceneryHandles,
  prop: <T extends THREE.Object3D>(o: T) => T,
  honey: THREE.Material,
  wood: THREE.Material,
): void {
  const P = L.patcher;
  if (P) {
    const patcher = makePatcher();
    patcher.position.set(P.at.x, P.at.y, P.at.z);
    handles.patcher = prop(patcher);
    handles.extras.push(patcher);
    if (P.placesSpool && handles.rack) {
      const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 12), plain('#f6e3b8'));
      spool.position.set(0.3, 0.37, 0.05);
      spool.visible = false;
      handles.rack.add(spool);
      handles.patcherSpool = spool;
      handles.extras.push(spool);
    }
    const S = P.sign;
    if (S) {
      // Two posts, a board, one cell per collectible (grey until found).
      for (const dx of [-0.55, 0.55]) handles.extras.push(prop(box(0.07, 1.25, 0.07, wood, S.x + dx, S.y + 0.62, S.z)));
      handles.extras.push(prop(box(1.3, 0.55, 0.06, honey, S.x, S.y + 1.05, S.z - 0.02)));
      handles.signCells = PATCH_BOARD.map((c, i) => {
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(0.34, 0.36),
          new THREE.MeshStandardMaterial({ color: '#4a4660', roughness: 0.9 }),
        );
        mesh.position.set(S.x - 0.4 + i * 0.4, S.y + 1.05, S.z + 0.02);
        mesh.userData.color = c.color;
        handles.extras.push(prop(mesh));
        return { id: c.id, mesh };
      });
    }
  }
  const C = L.cartTrial;
  if (C) {
    const cart = makeCart(honey, wood);
    cart.position.set(C.x, C.y, C.z);
    handles.trialCart = prop(cart);
    handles.extras.push(cart);
  }
}

/** Level 4: rear-lane track bed (with the trench gap), the cart, the basket and its lift. */
function buildDelivery(
  L: LevelData,
  handles: SceneryHandles,
  prop: <T extends THREE.Object3D>(o: T) => T,
  root: THREE.Group,
  honey: THREE.Material,
  wood: THREE.Material,
): void {
  const D = L.delivery;
  if (!D) return;
  const T = D.track;
  const bedMat = clothMaterial({ base: PALETTE.indigoDeep, accent: '#6d7fbf', cell: 6, repeat: [6, 1] });
  const rail = plain('#7d7f86', { metalness: 0.4 });
  const pieces = T.gap
    ? [
        [T.fromX - 0.8, T.gap.minX],
        [T.gap.maxX, T.toX + 0.8],
      ]
    : [[T.fromX - 0.8, T.toX + 0.8]];
  for (const [a, b] of pieces) {
    const w = b - a;
    root.add(box(w, T.y + 1.2, 0.6, bedMat, (a + b) / 2, (T.y - 1.2) / 2, T.z));
    for (const dz of [-0.14, 0.14]) root.add(box(w, 0.03, 0.04, rail, (a + b) / 2, T.y + 0.015, T.z + dz));
    const n = Math.floor(w / 0.35);
    for (let i = 0; i < n; i++) root.add(box(0.07, 0.02, 0.4, honey, a + (i + 0.5) * (w / n), T.y + 0.005, T.z));
  }

  const cart = makeCart(honey, wood);
  cart.position.set(T.fromX, T.y, T.z);
  handles.cart = prop(cart);

  // Basket: rides the cart, then rises on the lift beside the dock.
  const basket = new THREE.Group();
  basket.add(box(0.4, 0.24, 0.32, clothMaterial({ base: '#c9a46a', accent: '#7a4a1c', cell: 3 }), 0, 0.12, 0));
  const patch = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.14),
    clothMaterial({ base: '#8e3423', accent: '#e7c66b', cell: 4, border: PALETTE.thread }, { side: THREE.DoubleSide }),
  );
  patch.position.set(0, 0.28, 0);
  patch.rotation.x = -0.4;
  basket.add(patch);
  basket.position.set(T.fromX, D.basket.fromY, T.z);
  handles.basket = prop(basket);

  // Lift: two posts from the lane up past the dock, and a receiving base on the lane.
  const top = D.basket.toY + 0.6;
  for (const dx of [-0.28, 0.28]) root.add(box(0.07, top - T.y, 0.07, wood, T.toX + dx, (top + T.y) / 2, T.z - 0.22));
  root.add(box(0.7, 0.06, 0.1, wood, T.toX, top, T.z - 0.22));
  root.add(box(0.8, 0.12, 0.5, wood, T.toX, T.y + 0.06, T.z));
}

/** Level 3 on: the parts each toggle moves. mechanisms.ts animates them from state.toggleAnim. */
function buildToggles(
  L: LevelData,
  handles: SceneryHandles,
  prop: <T extends THREE.Object3D>(o: T) => T,
  honey: THREE.Material,
  wood: THREE.Material,
): void {
  for (const t of L.toggles ?? []) {
    const a = t.art ?? { minX: t.spot.x - 0.2, maxX: t.spot.x + 0.2, top: t.spot.y + 0.3, bottom: t.spot.y, z: 0 };
    const w = a.maxX - a.minX;
    const h = a.top - a.bottom;
    const cx = (a.minX + a.maxX) / 2;
    if (t.visual === 'sheet') {
      // Long sheet hanging from under the high deck; rolls up toward the top when clipped.
      const main = new THREE.Group();
      main.position.set(cx, a.top, a.z);
      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h, 1, 8),
        clothMaterial({ base: '#efe6d2', accent: '#c35b3c', cell: 8, border: PALETTE.thread, repeat: [1, 3] }, { side: THREE.DoubleSide }),
      );
      sheet.geometry.translate(0, -h / 2, 0);
      sheet.castShadow = true;
      main.add(sheet);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, w + 0.06, 12), clothMaterial({ base: '#efe6d2', accent: '#c35b3c' }));
      roll.rotation.z = Math.PI / 2;
      roll.position.set(cx, a.top - 0.06, a.z + 0.04);
      roll.visible = false;
      // Wooden clip (木夾扣) on the deck at the F spot.
      const clip = new THREE.Group();
      clip.position.set(t.spot.x, t.spot.y, -0.2);
      clip.add(box(0.08, 0.3, 0.08, wood, 0, 0.15, 0));
      const jaw = box(0.2, 0.06, 0.1, honey, 0.08, 0.3, 0);
      clip.add(jaw);
      prop(clip);
      handles.toggles[t.id] = { main: prop(main), extra: prop(roll) };
    } else if (t.visual === 'pad') {
      // Guardrail with the folded cloth pad on it; both swing down flat over the trough.
      const gate = t.gate!;
      const main = new THREE.Group();
      main.position.set((gate.minX + gate.maxX) / 2, gate.bottom, 0.1);
      const gh = gate.top - gate.bottom;
      main.add(box(0.08, gh, 0.08, wood, 0, gh / 2, -0.25));
      main.add(box(0.08, gh, 0.08, wood, 0, gh / 2, 0.25));
      main.add(box(0.06, 0.06, 0.6, wood, 0, gh - 0.05, 0));
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, gh - 0.1, 0.5),
        clothMaterial({ base: '#6e7536', accent: '#e7c66b', cell: 5, border: PALETTE.thread }),
      );
      pad.position.set(-0.06, (gh - 0.1) / 2, 0);
      pad.castShadow = true;
      main.add(pad);
      // Trough (搬運槽) under the pad: a dark slot in the low floor.
      prop(box(Math.max(0.4, w), 0.03, 0.55, plain('#2a2440'), a.minX + w / 2 + 0.25, gate.bottom + 0.005, 0.05));
      handles.toggles[t.id] = { main: prop(main) };
    } else if (t.visual === 'pickup') {
      // Clip template (布夾樣板): a small cut-out card on the floor, bobbing until taken.
      const main = new THREE.Group();
      main.position.set(t.spot.x, t.spot.y + 0.12, 0.15);
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 0.02),
        clothMaterial({ base: '#e6d6b5', accent: '#8e3423', cell: 3, border: '#8e3423' }),
      );
      main.add(card);
      const clipShape = box(0.05, 0.12, 0.03, honey, 0, 0, 0.02);
      main.add(clipShape);
      handles.toggles[t.id] = { main: prop(main) };
    } else if (t.visual === 'board') {
      // Support board (承托板) standing against the back wall of the trench, facing the camera.
      // It tips forward around X and lies flat across the trench, covering the rear lane too.
      const { back, front } = L.depth;
      const lane = L.delivery?.track.z ?? back;
      const z0 = Math.min(back, lane) - 0.45;
      const len = front - z0;
      const main = new THREE.Group();
      main.position.set(cx, a.bottom, z0);
      main.add(box(w, len, 0.08, honey, 0, len / 2, 0.04));
      for (const f of [0.15, 0.5, 0.85]) main.add(box(w, 0.05, 0.1, wood, 0, len * f, 0.06));
      main.rotation.x = -0.08;
      // Pull cord from the board's top corner down to a ring at the F spot in the yard.
      const pull = new THREE.Group();
      const ringY = t.spot.y + 0.75;
      pull.add(cord([[a.maxX - 0.05, a.bottom + len - 0.1, z0 + 0.1], [t.spot.x, ringY, 0.2]], '#e9c58a'));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 10, 20), brass());
      ring.position.set(t.spot.x, ringY - 0.08, 0.2);
      pull.add(ring);
      handles.toggles[t.id] = { main: prop(main), extra: prop(pull) };
    } else if (t.visual === 'lamp') {
      // Receiving station lamp: a post with a lantern that lights up.
      const main = new THREE.Group();
      main.position.set(t.spot.x, t.spot.y, -0.3);
      main.add(box(0.08, 0.7, 0.08, wood, 0, 0.35, 0));
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 12),
        new THREE.MeshStandardMaterial({ color: '#f6d58a', emissive: '#c98a2e', emissiveIntensity: 0.05, roughness: 0.4 }),
      );
      lamp.position.y = 0.8;
      main.add(lamp);
      handles.toggles[t.id] = { main: prop(main), extra: lamp };
    } else if (t.visual === 'ticket') {
      // Old cloth ticket on a post: flips round to show the stitch pattern on its back.
      const post = box(0.07, a.top - t.spot.y + 0.1, 0.07, wood, a.maxX + 0.05, (a.top + t.spot.y) / 2, a.z - 0.05);
      prop(post);
      const main = new THREE.Group();
      main.position.set((a.minX + a.maxX) / 2, (a.top + a.bottom) / 2, a.z);
      const w = a.maxX - a.minX;
      const h = a.top - a.bottom;
      const front = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        clothMaterial({ base: '#d9c7a3', accent: '#6e7536', cell: 4, border: PALETTE.thread }),
      );
      const backFace = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        clothMaterial({ base: PALETTE.sheetLining, accent: '#2f6e64', cell: 7, border: '#2f6e64' }, { emissive: '#1b3a36' }),
      );
      backFace.rotation.y = Math.PI;
      backFace.position.z = -0.01;
      main.add(front, backFace);
      if (t.lettering) {
        // Front-only (single-sided) lettering: it turns away with the sign (labels.ts moves it onto the model).
        const label = textLabel(t.lettering.text, t.lettering.width);
        label.position.z = t.lettering.back ? -0.016 : 0.006;
        if (t.lettering.back) label.rotation.y = Math.PI;
        label.userData.curioLabel = t.id;
        main.add(label);
        handles.curioLabels[t.id] = label;
      }
      handles.toggles[t.id] = { main: prop(main) };
    } else if (t.visual === 'rubbing') {
      // Rubbing board: slides up out of the bank beside the pad while the raft waits mid-river.
      const main = new THREE.Group();
      main.position.set(t.spot.x, t.spot.y, -0.35);
      main.add(box(0.36, 0.42, 0.05, clothMaterial({ base: '#d9c7a3', accent: '#2b4f6e', cell: 5, border: PALETTE.thread }), 0, 0.21, 0));
      main.add(box(0.42, 0.05, 0.08, wood, 0, 0.44, 0));
      const mark = box(0.22, 0.12, 0.01, plain('#2b4f6e'), 0, 0.22, 0.03);
      mark.visible = false;
      main.add(mark);
      main.scale.y = 0.05;
      handles.toggles[t.id] = { main: prop(main), extra: mark };
    } else if (t.visual === 'lever') {
      // Floor lever with a red knob: tips over (rotation.z) when pulled.
      const base = new THREE.Group();
      base.position.set(t.spot.x, t.spot.y, -0.3);
      base.add(box(0.3, 0.08, 0.2, wood, 0, 0.04, 0));
      const arm = new THREE.Group();
      arm.position.y = 0.08;
      arm.add(box(0.05, 0.55, 0.05, honey, 0, 0.27, 0));
      arm.add(box(0.11, 0.11, 0.11, plain('#c0392b'), 0, 0.57, 0));
      arm.rotation.z = 0.35;
      base.add(arm);
      prop(base);
      handles.toggles[t.id] = { main: arm };
    } else if (t.visual === 'sendBasket') {
      // The basket waiting at the ramp head; slides down the cloth once sent (mechanisms.ts).
      const main = new THREE.Group();
      main.position.set(t.spot.x, t.spot.y, -0.15);
      main.add(box(0.4, 0.24, 0.32, clothMaterial({ base: '#c9a46a', accent: '#7a4a1c', cell: 3 }), 0, 0.12, 0));
      const corner = new THREE.Mesh(
        new THREE.PlaneGeometry(0.26, 0.2),
        clothMaterial({ base: '#efe6d2', accent: '#5f6b33', cell: 4, border: '#8e3423' }, { side: THREE.DoubleSide }),
      );
      corner.position.set(0.12, 0.2, 0.17);
      corner.rotation.z = -0.3;
      main.add(corner);
      handles.toggles[t.id] = { main: prop(main) };
    } else if (t.visual === 'pocket') {
      // A stitched pocket on the cloth's free end, with a small glint; mechanisms.ts keeps it on the end.
      const main = new THREE.Group();
      main.add(box(0.2, 0.16, 0.02, clothMaterial({ base: '#c35b3c', accent: '#efe6d2', cell: 3 }), 0, -0.1, 0.06));
      const glint = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.05),
        new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffe08a', emissiveIntensity: 0.9 }),
      );
      glint.position.set(0.12, 0, 0.1);
      main.add(glint);
      main.visible = false;
      main.userData.glbName = `curio_${t.id}`;
      handles.toggles[t.id] = { main: prop(main), extra: glint };
      handles.extras.push(main);
    } else if (t.visual === 'curio') {
      // 探索 find: a small object at its spot; the glint shows once it can be taken (mechanisms.ts).
      const look = t.look ?? { shape: 'bead', color: '#c9a04a', z: -0.2 };
      const main = new THREE.Group();
      main.position.set(t.spot.x, t.spot.y, look.z);
      const mat = plain(look.color);
      switch (look.shape) {
        case 'thimble': {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.1, 14), mat);
          m.position.y = 0.05;
          main.add(m);
          break;
        }
        case 'box':
          main.add(box(0.36, 0.16, 0.24, mat, 0, 0.08, 0));
          main.add(box(0.38, 0.04, 0.26, wood, 0, 0.18, 0));
          break;
        case 'card':
          main.add(box(0.22, 0.15, 0.015, mat, 0, 0.1, 0));
          break;
        case 'sock': {
          // Pegged on a short cord: leg, foot, and the round patch under the heel.
          main.add(box(0.1, 0.2, 0.05, mat, 0, 0.32, 0), box(0.19, 0.09, 0.05, mat, 0.045, 0.2, 0), box(0.12, 0.04, 0.06, plain('#e9dcc0'), 0, 0.42, 0));
          const patch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 14), plain('#e8b530'));
          patch.rotation.x = Math.PI / 2;
          patch.position.set(0.0, 0.2, 0);
          main.add(patch, box(0.025, 0.08, 0.06, wood, 0, 0.47, 0), box(0.012, 0.98, 0.012, plain('#e9dcc0'), 0, 0.98, -0.02));
          break;
        }
        case 'button': {
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 16), mat);
          m.rotation.x = Math.PI / 2;
          m.position.y = 0.07;
          main.add(m);
          break;
        }
        default: {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), mat);
          m.position.y = 0.05;
          main.add(m);
        }
      }
      const glint = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.05),
        new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffe08a', emissiveIntensity: 0.9 }),
      );
      glint.position.set(0.1, look.glintY ?? 0.28, (look.glintZ ?? look.z + 0.1) - look.z);
      glint.visible = false;
      main.add(glint);
      if (look.label) {
        // Lettering the model leaves out (labels.ts moves it onto the model's node when there is one).
        const label = textLabel(look.label, look.labelOn?.width ?? 0.24);
        label.position.set(0, 0.15, 0.012);
        label.userData.curioLabel = t.id;
        main.add(label);
        handles.curioLabels[t.id] = label;
      }
      main.userData.glbName = `curio_${t.id}`;
      handles.toggles[t.id] = { main: prop(main), extra: glint };
      handles.extras.push(main);
    } else if (t.visual === 'ladder') {
      const main = prop(buildDropLadder(cx, a.top, a.bottom, a.z));
      handles.toggles[t.id] = { main };
      handles.extras.push(main);
    } else if (t.visual === 'door') {
      const { main, frame, bar } = buildAlleyDoor(cx, w, h, a.bottom, a.z, !t.layer);
      handles.toggles[t.id] = { main: prop(main), extra: prop(bar) };
      handles.extras.push(main, prop(frame), bar);
    } else if (t.visual === 'handover') {
      // Receiving table at the dyehouse door.
      const main = new THREE.Group();
      main.position.set(t.spot.x, t.spot.y, -0.45);
      main.add(box(0.7, 0.06, 0.4, honey, 0, 0.55, 0));
      for (const dx of [-0.3, 0.3]) main.add(box(0.06, 0.55, 0.06, wood, dx, 0.27, 0));
      handles.toggles[t.id] = { main: prop(main) };
    } else if (t.visual === 'seat') {
      // Empty clip seat on the deck; the patterned cloth on the line behind droops over the window until fixed.
      const seat = new THREE.Group();
      seat.position.set(t.spot.x, t.spot.y, -0.2);
      seat.add(box(0.08, 0.3, 0.08, wood, 0, 0.15, 0));
      const newClip = box(0.2, 0.06, 0.1, plain('#8e3423'), 0.08, 0.3, 0);
      newClip.visible = false;
      seat.add(newClip);
      prop(seat);
      const cloth = new THREE.Group();
      cloth.position.set(cx, a.top, a.z + 0.05);
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.32, h, 4, 6),
        clothMaterial({ base: '#8e3423', accent: '#e7c66b', cell: 5, border: PALETTE.thread, repeat: [2, 2] }, { side: THREE.DoubleSide }),
      );
      panel.geometry.translate(0, -h / 2, 0);
      panel.castShadow = true;
      cloth.add(panel);
      cloth.userData.newClip = newClip;
      handles.toggles[t.id] = { main: prop(cloth), extra: newClip };
    }
  }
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
