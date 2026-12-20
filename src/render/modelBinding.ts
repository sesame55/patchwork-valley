import * as THREE from 'three';
import type { LevelData } from '../level/types';
import type { SceneryHandles } from './placeholders';

/**
 * All levels: Codex's mechanism models (one node per moving part, pivot at the node origin,
 * built on the greybox coordinates) follow the placeholder parts they replace.
 *
 * Each frame a model node copies its placeholder's change since the start:
 *   p = position offset, r = rotation offset, s = scale ratio, v = visibility.
 * So animation stays in view.ts / placeholders.ts, and the placeholder meshes are simply hidden.
 */

type Modes = string; // any of 'p', 'r', 's', 'v'
type Pick = (h: SceneryHandles, L: LevelData) => THREE.Object3D | undefined;

const toggleBy =
  (visual: string, part: 'main' | 'extra'): Pick =>
  (h, L) => {
    const t = L.toggles?.find((x) => x.visual === visual);
    return t ? h.toggles[t.id]?.[part] : undefined;
  };

/** Node name (H02/H04/H05 §07) → placeholder part and what to copy. Unlisted nodes stay static. */
const BINDINGS: Record<string, [Pick, Modes]> = {
  flap: [(h) => h.flapPivot, 'r'],
  latch_ring: [(h) => h.latchRing, 'pr'],
  door_panel: [(h) => h.doorPanel, 's'],
  back_door_roll: [(h) => h.doorRoll, 'sv'],
  trial_cart: [(h) => h.trialCart, 'pr'],
  rack_spool: [(h) => h.patcherSpool, 'v'],
  patcher: [(h) => h.patcher, 'pr'],
  // 補丁工坊
  cover: [(h) => h.flapPivot, 'r'],
  cover_toggle: [(h) => h.coverCords[0], 'v'],
  aux_rope: [(h) => h.coverCords[1], 'v'],
  door_bar: [(h) => h.doorBar, 'p'],
  back_door: [(h) => h.doorPanel, 's'],
  rack: [(h) => h.rack, 'p'],
  pulley: [(h) => h.pulley, 'r'],
  check_pawl: [(h) => h.checkPawl, 'r'],
  sample_patch: [(h) => h.sample, 'v'],
  // 雙層曬布巷
  long_sheet: [toggleBy('sheet', 'main'), 'sv'],
  sheet_roll: [toggleBy('sheet', 'extra'), 'v'],
  guardrail_pad: [toggleBy('pad', 'main'), 'r'],
  clip_template: [toggleBy('pickup', 'main'), 'prv'],
  seat_clip_new: [toggleBy('seat', 'extra'), 'v'],
  patterned_cloth: [toggleBy('seat', 'main'), 'prs'],
  // 百衲布廣場
  plaza_cloth: [(h) => h.flapPivot, 'r'],
  plaza_cloth_toggle: [(h) => h.coverCords[0], 'v'],
  support_board: [toggleBy('board', 'main'), 'r'],
  board_pull: [toggleBy('board', 'extra'), 'v'],
  cart: [(h) => h.cart, 'pr'],
  basket: [(h) => h.basket, 'pv'],
  old_ticket: [toggleBy('ticket', 'main'), 'r'],
  delivery_rack: [(h) => h.rack, 'p'],
  // 舊被單谷 ✦ 探索 (H03 §04.13). Both rest where their placeholders start (critter at spots[0],
  // pocket at the origin), so position deltas carry the run arc and the cloth-end follow as is.
  critter: [(h) => h.critter, 'pr'],
  curio_pocket: [toggleBy('pocket', 'main'), 'pv'],
  glint: [toggleBy('pocket', 'extra'), 'r'],
};

interface Rest {
  pos: THREE.Vector3;
  rot: THREE.Euler;
  scale: THREE.Vector3;
}
const restOf = (o: THREE.Object3D): Rest => ({
  pos: o.position.clone(),
  rot: o.rotation.clone(),
  scale: o.scale.clone(),
});

interface Binding {
  node: THREE.Object3D;
  from: THREE.Object3D;
  modes: Modes;
  nodeRest: Rest;
  fromRest: Rest;
}

export class ModelBinding {
  private readonly bindings: Binding[] = [];
  /** station_lamp: the model's glowing materials and the placeholder lamp they mirror. */
  private lamp: { mats: THREE.MeshStandardMaterial[]; from: THREE.MeshStandardMaterial } | null = null;
  /** Names bound, for the debug line and tests. */
  readonly bound: string[] = [];

  constructor(props: THREE.Object3D, handles: SceneryHandles, level: LevelData) {
    props.traverse((node) => {
      const entry = BINDINGS[node.name];
      if (!entry) return;
      const from = entry[0](handles, level);
      if (!from) return;
      this.bindings.push({ node, from, modes: entry[1], nodeRest: restOf(node), fromRest: restOf(from) });
      this.bound.push(node.name);
    });
    const lampNode = props.getObjectByName('station_lamp');
    const lampToggle = level.toggles?.find((t) => t.visual === 'lamp');
    const lampFrom = lampToggle && (handles.toggles[lampToggle.id]?.extra as THREE.Mesh | undefined);
    if (lampNode && lampFrom) {
      const mats: THREE.MeshStandardMaterial[] = [];
      lampNode.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if ((o as THREE.Mesh).isMesh && m?.emissive && m.emissive.getHex() !== 0) mats.push(m);
      });
      // No emissive material in the model: light the middle part (the lantern) instead.
      if (!mats.length) {
        const lantern = lampNode.children[1] as THREE.Mesh | undefined;
        if (lantern?.isMesh) {
          const m = (lantern.material as THREE.MeshStandardMaterial).clone();
          m.emissive = new THREE.Color('#c98a2e');
          lantern.material = m;
          mats.push(m);
        }
      }
      if (mats.length) {
        this.lamp = { mats, from: lampFrom.material as THREE.MeshStandardMaterial };
        this.bound.push('station_lamp');
      }
    }
  }

  /** Copy this frame's placeholder changes onto the model nodes. */
  update(): void {
    for (const b of this.bindings) {
      const { node, from, modes, nodeRest: n, fromRest: f } = b;
      if (modes.includes('p'))
        node.position.set(
          n.pos.x + from.position.x - f.pos.x,
          n.pos.y + from.position.y - f.pos.y,
          n.pos.z + from.position.z - f.pos.z,
        );
      if (modes.includes('r'))
        node.rotation.set(
          n.rot.x + from.rotation.x - f.rot.x,
          n.rot.y + from.rotation.y - f.rot.y,
          n.rot.z + from.rotation.z - f.rot.z,
        );
      if (modes.includes('s'))
        node.scale.set(
          (n.scale.x * from.scale.x) / (f.scale.x || 1),
          (n.scale.y * from.scale.y) / (f.scale.y || 1),
          (n.scale.z * from.scale.z) / (f.scale.z || 1),
        );
      if (modes.includes('v')) node.visible = from.visible;
    }
    if (this.lamp) for (const m of this.lamp.mats) m.emissiveIntensity = this.lamp.from.emissiveIntensity;
  }
}

/** Layer the camera never renders: hidden placeholders keep their `visible` flag for the bindings. */
export const HIDDEN_LAYER = 31;

/**
 * Hide the placeholder meshes that the models replace. Program-drawn lines inside props
 * (ropes, pull cords, bar ties) stay; static placeholder lines (drying lines) go with the set.
 * `keep` lists placeholder parts the models do not cover (patcher, sign, trial cart…).
 */
export function hidePlaceholders(h: SceneryHandles, keep: THREE.Object3D[]): void {
  const kept = new Set<THREE.Object3D>();
  for (const k of keep) k.traverse((o) => kept.add(o));
  const props = new Set<THREE.Object3D>();
  for (const p of h.props) p.traverse((o) => props.add(o));
  h.root.traverse((o) => {
    if (o === h.root || kept.has(o)) return;
    const mesh = (o as THREE.Mesh).isMesh;
    const line = (o as THREE.Line).isLine;
    if (mesh || (line && !props.has(o))) o.layers.set(HIDDEN_LAYER);
  });
}
