import * as THREE from 'three';
import type { LevelData } from '../level/types';
import type { SceneryHandles } from './placeholders';

/**
 * Lettering for ✦ finds whose model has none (level 4's old sign): ride on the model's node,
 * above its middle and just in front of its face, so it follows the tilt and hides with it.
 */
export function mountLabels(props: THREE.Object3D, scenery: SceneryHandles, level: LevelData): void {
  for (const [id, label] of Object.entries(scenery.curioLabels)) {
    const toggle = level.toggles?.find((t) => t.id === id);
    // Level 7's route sign (H01 §15.11 J): lettering on the sign's own node, not a curio_ one.
    const node = props.getObjectByName(`curio_${id}`) ?? (toggle?.lettering && props.getObjectByName(toggle.lettering.node));
    if (!node) continue;
    props.updateWorldMatrix(true, true);
    // Level 6's tag: a given spot on a given face (H01 §15.11 I), in that face's own frame.
    const on = toggle?.look?.labelOn ?? toggle?.lettering;
    const face = on && node.getObjectByName(on.node);
    if (on && face) {
      const fs = face.getWorldScale(new THREE.Vector3());
      face.add(label);
      label.position.set(...on.at);
      label.rotation.set(0, 'back' in on && on.back ? Math.PI : 0, 0);
      label.scale.set(1 / (fs.x || 1), 1 / (fs.y || 1), 1 / (fs.z || 1));
      label.layers.set(0);
      continue;
    }
    const box = new THREE.Box3().setFromObject(node);
    const size = box.getSize(new THREE.Vector3());
    const at = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y + size.y * 0.7, box.max.z + 0.01);
    const scale = node.getWorldScale(new THREE.Vector3());
    node.add(label);
    label.position.copy(node.worldToLocal(at));
    label.scale.set(1 / (scale.x || 1), 1 / (scale.y || 1), 1 / (scale.z || 1));
    label.layers.set(0);
  }
}
