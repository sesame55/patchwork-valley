import { mountFold } from './fold16';
import * as THREE from 'three';
import type { LevelData } from '../level/types';
import type { SceneryHandles } from './placeholders';

/**
 * All levels: Codex's mechanism models (one node per moving part, pivot at the node origin,
 * built on the greybox coordinates) follow the placeholder parts they replace.
 *
 * Each frame a model node copies its placeholder's change since the start:
 *   p = position offset, r = rotation offset, s = scale ratio, v = visibility,
 *   S = absolute scale (model rest × placeholder scale): for placeholders that start squashed
 *       (the rubbing board rests at scale.y 0.05 while the model rests at full size).
 * So animation stays in the view parts / placeholders.ts, and the placeholder meshes are simply hidden.
 */

type Modes = string; // any of 'p', 'r', 's', 'S', 'v'
type Pick = (h: SceneryHandles, L: LevelData) => THREE.Object3D | undefined;

const toggleBy =
  (visual: string, part: 'main' | 'extra'): Pick =>
  (h, L) => {
    const t = L.toggles?.find((x) => x.visual === visual);
    return t ? h.toggles[t.id]?.[part] : undefined;
  };

/** Node name (H02/H04/H05 §07) → placeholder part and what to copy. Unlisted nodes stay static. */
const BINDINGS: Record<string, [Pick, Modes]> = {
  quilt_half_left: [(h) => h.halfWindows?.left, 'p'],
  quilt_half_right: [(h) => h.halfWindows?.right, 'p'],
  quilt_white_line: [(h) => h.halfWindows?.white, 'S'],
  return_ladder: [(h) => h.ladders[0], 'v'],
  cloth_end: [(h) => h.toggles.clothEnd?.main, 'r'],
  reel_wheel_0: [(h) => h.reelStages[0]?.wheel, 'r'],
  reel_handle_0: [(h) => h.reelStages[0]?.handle, 'v'],
  reel_pawl_0: [(h) => h.reelStages[0]?.pawl, 'r'],
  reel_wheel_1: [(h) => h.reelStages[1]?.wheel, 'r'],
  reel_handle_1: [(h) => h.reelStages[1]?.handle, 'v'],
  reel_pawl_1: [(h) => h.reelStages[1]?.pawl, 'r'],
  reel_wheel_2: [(h) => h.reelStages[2]?.wheel, 'r'],
  reel_handle_2: [(h) => h.reelStages[2]?.handle, 'v'],
  reel_pawl_2: [(h) => h.reelStages[2]?.pawl, 'r'],
  ending_front: [(h) => h.flipEnding?.front, 'v'],
  ending_cart: [(h) => h.flipEnding?.cart, 'pv'],
  ending_raft: [(h) => h.flipEnding?.raft, 'pv'],
  ending_child: [(h) => h.flipEnding?.child, 'pr'],
  ending_patch: [(h) => h.flipEnding?.patch, 'v'],
  ending_yarn: [(h) => h.flipEnding?.yarn, 'p'],
  sorter_pointer: [(h) => h.sorterPointer, 'r'],
  icon_bag: [(h) => h.sorterIcons?.bag, 'v'],
  icon_window: [(h) => h.sorterIcons?.window, 'v'],
  sort_basket: [(h) => h.sorterBasket, 'pv'],
  sort_sign: [toggleBy('ticket', 'main'), 'r'],
  flap: [(h) => h.flapPivot, 'rp'],
  latch_ring: [(h) => h.latchRing, 'pr'],
  door_panel: [(h) => h.doorPanel, 's'],
  back_door_roll: [(h) => h.doorRoll, 'sv'],
  trial_cart: [(h) => h.trialCart, 'pr'],
  rack_spool: [(h) => h.patcherSpool, 'v'],
  patcher: [(h) => h.patcher, 'pr'],
  // 補丁工坊
  cover: [(h) => h.flapPivot, 'rp'],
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
  roof_ladder: [toggleBy('ladder', 'main'), 's'],
  alley_door: [toggleBy('door', 'main'), 'r'],
  clip_template: [toggleBy('pickup', 'main'), 'prv'],
  seat_clip_new: [toggleBy('seat', 'extra'), 'v'],
  patterned_cloth: [toggleBy('seat', 'main'), 'prs'],
  // 百衲布廣場
  plaza_cloth: [(h) => h.flapPivot, 'rp'],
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
  // 回線渡口、風箱染坊 (H01 §15.11 B). Both levels share the reel and the rubbing board.
  reel_wheel: [(h) => h.reelWheel, 'r'],
  reel_pawl: [(h) => h.reelPawl, 'r'],
  rubbing_board: [toggleBy('rubbing', 'main'), 'S'],
  rubbing_mark: [toggleBy('rubbing', 'extra'), 'v'],
  ferry_raft: [(h) => h.raft, 'p'],
  ferry_crank: [(h) => h.raftWinder, 'r'],
  ferry_rails: [(h) => h.raftRails, 'v'],
  ferry_gate: [(h) => h.ferryGate, 'p'],
  ferry_bell: [(h) => h.ferryBell, 'r'],
  ferry_bell_far: [(h) => h.ferryBellFar, 'r'],
  ferry_basket: [(h) => h.ferryBasket, 'pv'],
  dye_baffle: [(h) => h.dyeBaffle, 'r'],
  dye_outer: [(h) => h.dyeOuter, 'r'],
  dye_pleats: [(h) => h.dyePleats, 's'],
  dye_gap: [(h) => h.dyeGap, 'v'],
  dye_lever: [toggleBy('lever', 'main'), 'r'],
  dye_basket: [toggleBy('sendBasket', 'main'), 'prv'],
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
  private readonly animateFold?: () => void;
  private readonly bindings: Binding[] = [];
  /** station_lamp: the model's glowing materials and the placeholder lamp they mirror. */
  private lamp: { mats: THREE.MeshStandardMaterial[]; from: THREE.MeshStandardMaterial } | null = null;
  /** Names bound, for the debug line and tests. */
  readonly bound: string[] = [];

  constructor(props: THREE.Object3D, handles: SceneryHandles, level: LevelData) {
    if (level.cover) this.animateFold = mountFold(props, level.id, level.cover.openAngle);
    props.traverse((node) => {
      let entry = BINDINGS[node.name];
      // Level 2 on: any `curio_<toggle id>` node of a 'curio' find shows until it is taken.
      if (!entry && node.name.startsWith('curio_')) {
        const id = node.name.slice('curio_'.length);
        if (level.toggles?.some((t) => t.id === id && t.visual === 'curio')) entry = [(h) => h.toggles[id]?.main, 'v'];
      }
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
      if (modes.includes('S'))
        node.scale.set(n.scale.x * from.scale.x, n.scale.y * from.scale.y, n.scale.z * from.scale.z);
      if (modes.includes('v')) node.visible = from.visible;
    }
    this.animateFold?.();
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
