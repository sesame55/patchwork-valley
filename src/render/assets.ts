import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { loadModel } from './models';

/**
 * Asset manifest: public/assets/manifest.json.
 * Each entry is a path relative to public/assets/, or null to keep the placeholder.
 */
export interface AssetManifest {
  /** Shared by every level. */
  character: string | null;
  /** 舊被單谷's static scene (levels with `usesAssetManifest`). */
  scene: string | null;
  clothTexture: string | null;
  /** Per level: static scene and mechanism models, by level id. */
  levels?: Record<string, { static?: string | null; props?: string | null }>;
  /**
   * 線團鼠 shared by levels whose props have no `critter` node (H03 §04.13: threadtail.glb, root node
   * `critter`, clips idle / hop / happy). Not loaded where the props already carry one (level 1).
   */
  companion?: string | null;
}

export interface LoadedAssets {
  character: GLTF | null;
  scene: GLTF | null;
  /** Mechanism models: one node per moving part, named as in the level handoff (H02/H04/H05 §07). */
  props: GLTF | null;
  /** Shared 線團鼠 model (manifest `companion`), only when the level needs it. */
  companion: GLTF | null;
  clothTexture: THREE.Texture | null;
  /** Human-readable status per slot, shown in the debug line. */
  status: Record<'character' | 'scene' | 'props' | 'companion' | 'clothTexture', string>;
  /** Milliseconds each slot took to fetch and parse (debug panel, H01 §18.9); `total` is the whole load. */
  timings: Partial<Record<'manifest' | 'character' | 'scene' | 'props' | 'companion' | 'clothTexture' | 'total', number>>;
}

const BASE = `${import.meta.env.BASE_URL}assets/`;

/** The files of one level named in the manifest (also what ahead.ts fetches early). */
export function levelPaths(manifest: AssetManifest, levelId: string, levelOneScene: boolean) {
  const level = manifest.levels?.[levelId];
  return {
    character: manifest.character,
    scene: levelOneScene ? manifest.scene : (level?.static ?? null),
    props: level?.props ?? null,
    companion: manifest.companion ?? null,
  };
}

/**
 * Load the shared character and cloth texture, plus the scene (and props) of one level, and the
 * shared 線團鼠 when the level has one (`wantsCompanion`) that its props don't carry.
 */
export async function loadAssets(levelId: string, levelOneScene: boolean, wantsCompanion = false): Promise<LoadedAssets> {
  const result: LoadedAssets = {
    character: null,
    scene: null,
    props: null,
    companion: null,
    clothTexture: null,
    status: { character: '暫代', scene: '灰盒', props: '灰盒', companion: '暫代', clothTexture: '暫代' },
    timings: {},
  };
  const t0 = performance.now();
  const since = (t: number) => Math.round(performance.now() - t);
  let manifest: AssetManifest;
  try {
    const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
    manifest = (await res.json()) as AssetManifest;
    result.timings.manifest = since(t0);
  } catch {
    return result;
  }
  const paths = levelPaths(manifest, levelId, levelOneScene);
  const tryGLB = async (slot: 'character' | 'scene' | 'props' | 'companion') => {
    const path = paths[slot];
    if (!path) return;
    const t = performance.now();
    result[slot] = await loadModel(path);
    if (result[slot]) result.timings[slot] = since(t);
    result.status[slot] = result[slot] ? path : '載入失敗，暫代';
  };
  const tryTexture = async () => {
    if (!manifest.clothTexture) return;
    const t = performance.now();
    try {
      result.clothTexture = await new THREE.TextureLoader().loadAsync(BASE + manifest.clothTexture);
      result.status.clothTexture = manifest.clothTexture;
      result.timings.clothTexture = since(t);
    } catch (e) {
      console.warn('[assets] clothTexture 載入失敗，改用暫代：', e);
      result.status.clothTexture = '載入失敗，暫代';
    }
  };
  await Promise.all([tryGLB('character'), tryGLB('scene'), tryGLB('props'), tryTexture()]);
  const own = result.props && propsCritter(result.props.scene);
  if (wantsCompanion && !own) await tryGLB('companion');
  else if (own) result.status.companion = '機關包內';
  result.timings.total = since(t0);
  return result;
}

/**
 * The props' own 線團鼠 for play (level 1), or none. Level 8's props carry one too, but only for the
 * ending (ending_front/ending_yarn/critter): that one never stands in for the playing companion.
 */
export function propsCritter(root: THREE.Object3D): THREE.Object3D | undefined {
  let found: THREE.Object3D | undefined;
  root.traverse((o) => {
    if (found || o.name !== 'critter') return;
    let a: THREE.Object3D | null = o;
    while (a && a.name !== 'ending_front') a = a.parent;
    if (!a) found = o;
  });
  return found;
}

/** Scale a model so its bounding box is `height` tall with its feet at the origin. */
export function fitToHeight(obj: THREE.Object3D, height: number): void {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  if (size.y <= 0) return;
  const s = height / size.y;
  obj.scale.multiplyScalar(s);
  const box2 = new THREE.Box3().setFromObject(obj);
  const c = box2.getCenter(new THREE.Vector3());
  obj.position.x -= c.x;
  obj.position.z -= c.z;
  obj.position.y -= box2.min.y;
  setShadows(obj);
}

/**
 * Every mesh of a model casts and receives shadows, except one (or the meshes under a node) whose
 * glTF extras say `castShadow: false` (H01 §18.9: far backdrops, floors); `skip` leaves some out.
 */
export function setShadows(root: THREE.Object3D, skip?: (o: THREE.Object3D) => boolean): void {
  const walk = (o: THREE.Object3D, cast: boolean) => {
    const c = cast && o.userData.castShadow !== false;
    if ((o as THREE.Mesh).isMesh && !skip?.(o)) {
      o.castShadow = c;
      o.receiveShadow = true;
    }
    for (const child of o.children) walk(child, c);
  };
  walk(root, true);
}
