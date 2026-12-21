import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Mesh, Object3D } from 'three';

const pieces: Record<string, [string, string]> = {
  'old-sheet-valley': ['valley_fold','flap'],
  'patch-shop': ['shop_fold','cover'],
  'patchwork-plaza': ['plaza_fold','plaza_cloth'],
  'bellows-dyehouse': ['dye_fold','flap'],
};

// Keep the original hinge, animation binding and interaction volumes.
export function mountFold(props: Object3D, id: string, angle: number) {
  if (typeof window === 'undefined' || !Object.hasOwn(pieces, id)) return;
  const [file, name] = pieces[id];
  const pivot = props.getObjectByName(name);
  if (!pivot) return;
  const weights: number[][] = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const update = () => {
    const u = Math.max(0, Math.min(1, pivot.rotation.x / angle));
    const curl = reduced.matches ? 0 : Math.sin(Math.PI * Math.min(1, u / .63)) * .82;
    const crease = reduced.matches ? 0 : Math.sin(Math.PI * u) ** 2 * (id === 'patchwork-plaza' ? .99 : .84);
    for (const w of weights) { w[0] = curl; w[1] = crease; }
  };
  new GLTFLoader().load(import.meta.env.BASE_URL + 'assets/models/' + file + '.glb', ({scene}) => {
    scene.traverse(node => {
      const m = node as Mesh;
      if (m.morphTargetInfluences?.length === 2) {
        weights.push(m.morphTargetInfluences);
        m.castShadow = m.receiveShadow = true;
      }
    });
    if (!weights.length) return;
    for (const child of pivot.children) child.visible = false;
    pivot.add(scene);
    update();
  }, undefined, e => console.warn(file, e));
  return update;
}

