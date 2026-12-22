import { districtLife } from './district';
import { loadModel } from './models';
import * as THREE from 'three';
import type { Game } from '../game/game';
import type { LevelData, Resident } from '../level/types';

/**
 * Residents in the scene (H01 §18.11), greybox fallback while loading. Reads the game every
 * frame and changes nothing in it. Node names match the art request in H01 §18.11:
 * `resident_<id>` for a person, `resident_<id>_change` for what appears when their errand is done.
 * A resident that `follows: 'patcher'` uses the existing patcher model and gets only the change.
 */
const std = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

/** Yellow-hat child, about 0.78 tall, feet at the origin, facing +Z. */
function buildKid(id: string, coatColor = '#4f74a8', hat = '#f2c230'): { root: THREE.Group; arm: THREE.Object3D } {
  const root = new THREE.Group();
  root.name = `resident_${id}`;
  const coat = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.22, 4, 12), std(coatColor));
  coat.position.y = 0.3;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), std('#f0cfa8'));
  head.position.y = 0.6;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.135, 0.1, 18), std(hat));
  crown.position.y = 0.7;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 20), std(hat));
  brim.position.set(0, 0.66, 0.03);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 10), std('#b9874a'));
  button.rotation.x = Math.PI / 2;
  button.position.set(0, 0.36, 0.135);
  const arm = new THREE.Group();
  arm.name = 'arm_R';
  arm.position.set(0.15, 0.42, 0);
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.16, 3, 8), std(coatColor));
  sleeve.position.y = -0.1;
  arm.add(sleeve);
  const armL = sleeve.clone();
  armL.position.set(-0.15, 0.32, 0);
  for (const leg of [-0.06, 0.06]) {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.1, 3, 8), std('#3a2b22'));
    l.position.set(leg, 0.07, 0);
    root.add(l);
  }
  root.add(coat, head, crown, brim, button, arm, armL);
  return { root, arm };
}

/** 01: a little pennant on the bridge head (stitched window), rises when the errand is done. */
function buildFlag(id: string): THREE.Group {
  const g = new THREE.Group();
  g.name = `resident_${id}_change`;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.85, 8), std('#7a5434'));
  pole.position.y = 0.425;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.34, -0.09);
  shape.lineTo(0, -0.2);
  const cloth = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#e0a92e', side: THREE.DoubleSide }));
  cloth.name = 'flag_cloth';
  cloth.position.set(0.015, 0.83, 0);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06), new THREE.MeshStandardMaterial({ color: '#5a3a2a', side: THREE.DoubleSide }));
  win.rotation.z = 0.2;
  win.position.set(0.1, -0.1, 0.002);
  cloth.add(win);
  g.add(pole, cloth);
  return g;
}

/** 02: the workbench wheel that turns again once the measuring tape is back. */
function buildWorkbench(id: string): THREE.Group {
  const g = new THREE.Group();
  g.name = `resident_${id}_change`;
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.3), std('#8a5a33'));
  table.position.y = 0.42;
  for (const x of [-0.21, 0.21]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), std('#6b4426'));
    leg.position.set(x, 0.2, 0);
    g.add(leg);
  }
  const wheel = new THREE.Group();
  wheel.name = 'workbench_wheel';
  wheel.position.set(0.05, 0.62, 0);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 8, 28), std('#c9a04a')));
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.014, 0.014), std('#c9a04a'));
    spoke.rotation.z = (i * Math.PI) / 3;
    wheel.add(spoke);
  }
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 14), std('#c23b30'));
  spool.position.set(-0.17, 0.5, 0);
  g.add(table, wheel, spool);
  return g;
}

/** Models for a resident's body and the change their errand brings. */
const ART: Record<string, { body?: string; change?: string }> = {
  'valley-kid': { body: 'models/valley_kid.glb', change: 'models/valley_flag.glb' },
  'shop-patcher': { change: 'models/shop_bench.glb' },
};
export const residentFiles = (level: LevelData) =>
  (level.residents ?? []).flatMap((r) => [ART[r.id]?.body, ART[r.id]?.change]);

// Keep the placement wrapper stable while the optional art loads.
function swapArt(p: Placed, host: THREE.Group, file: string) {
  void loadModel(file).then(gltf => {
    if (!gltf) return;
    const { scene, animations } = gltf;
    const model = scene.getObjectByName(host.name);
    if (!model) return;
    model.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true; });
    host.clear();
    host.add(...model.children.slice());
    if (host !== p.body) return; // Flag and wheel are driven by the existing scene clock.
    p.arm = host.getObjectByName('arm_R');
    const mixer = new THREE.AnimationMixer(host);
    const actions = new Map(animations.map(c => [c.name, mixer.clipAction(c)]));
    let current: THREE.AnimationAction | undefined;
    p.animate = (name, dt) => {
      const next = actions.get(name);
      if (next && next !== current) {
        current?.fadeOut(0.1);
        current = next.reset().fadeIn(0.1).play();
      }
      mixer.update(dt);
    };
  });
}

interface Placed {
  animate?: (name: string, dt: number) => void;
  r: Resident;
  body?: THREE.Group;
  arm?: THREE.Object3D;
  change: THREE.Group;
  /** 0 → 1 as the change appears. */
  shown: number;
}

export class ResidentsView {
  readonly root = new THREE.Group();
  private readonly placed: Placed[] = [];

  private readonly district: ReturnType<typeof districtLife>;

  constructor(level: LevelData) {
    this.root.name = 'residents';
    this.district = districtLife(this.root, level.id);
    for (const r of level.residents ?? []) {
      if (r.inScene) continue; // drawn by the level's own scenery
      const c = r.change;
      const p: Placed = { r, change: !c ? new THREE.Group() : c.kind === 'flag' ? buildFlag(r.id) : buildWorkbench(r.id), shown: 0 };
      if (r.follows !== 'patcher') {
        const kid = r.id === 'lane-presser' ? buildKid(r.id, '#8a5f7a', '#e9dcc0') : buildKid(r.id); // greybox until its model
        p.body = kid.root;
        p.arm = kid.arm;
        kid.root.position.set(r.at.x, r.at.y, r.at.z);
        this.root.add(kid.root);
      }
      if (c) p.change.position.set(c.x, c.y, c.z);
      p.change.visible = false;
      this.root.add(p.change);
      this.placed.push(p);
      if (r.id === 'valley-kid') p.change.position.x -= 0.15; // Keep the pennant clear of the hat brim.
      const art = ART[r.id];
      if (art?.body && p.body) swapArt(p, p.body, art.body);
      if (art?.change) swapArt(p, p.change, art.change);
    }
  }

  /** Feet position of a resident drawn here (not for those that follow the patcher). */
  position(id: string): { x: number; y: number; z: number } | null {
    const p = this.placed.find((x) => x.r.id === id);
    return p?.body ? { x: p.body.position.x, y: p.r.at.y, z: p.body.position.z } : null;
  }

  update(game: Game, dt: number): void {
    this.district?.(game);
    const t = game.state.uiTime;
    for (const p of this.placed) {
      const done = game.quests[p.r.id] === 'done';
      // The change rises in over ~0.6 s the first time; a revisit shows it at once.
      p.shown = done ? (dt > 0 ? Math.min(1, p.shown + dt / 0.6) : 1) : 0;
      p.change.visible = p.shown > 0;
      if (p.change.visible) {
        const e = p.shown * p.shown * (3 - 2 * p.shown);
        p.change.scale.set(1, Math.max(0.001, e), 1);
        const cloth = p.change.getObjectByName('flag_cloth');
        if (cloth) cloth.rotation.y = Math.sin(t * 2.4) * 0.25;
        const wheel = p.change.getObjectByName('workbench_wheel');
        if (wheel) wheel.rotation.z -= dt * 2.2;
      }
      if (!p.body) continue;
      // Walk to where the game says they stand now (errand done: by the flag), then face the player.
      const goal = game.residentX(p.r);
      const x = p.body.position.x;
      const step = Math.sign(goal - x) * Math.min(Math.abs(goal - x), dt * 1.1);
      p.body.position.x = x + step;
      const px = game.state.player.x;
      p.body.rotation.y = step ? Math.sign(step) * 1.2 : Math.max(-0.7, Math.min(0.7, (px - x) * 0.4));
      p.body.position.y = p.r.at.y + (step ? Math.abs(Math.sin(t * 10)) * 0.03 : 0);
      // Done: waves now and then; otherwise the arm hangs.
      const wave = done && !step && Math.sin(t * 0.9) > 0;
      const talk = game.state.talk;
      const nod = talk?.id === p.r.id && t - talk.at < 0.8;
      if (p.animate) p.animate(step ? 'walk' : nod ? 'talk' : wave ? 'wave' : 'idle', dt);
      else if (p.arm) p.arm.rotation.z = wave ? 2.3 + Math.sin(t * 7) * 0.35 : 0;
    }
  }
}
