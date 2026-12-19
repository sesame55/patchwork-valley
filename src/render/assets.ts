import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * Asset manifest: public/assets/manifest.json.
 * Each entry is a path relative to public/assets/, or null to keep the placeholder.
 */
export interface AssetManifest {
  character: string | null;
  scene: string | null;
  clothTexture: string | null;
}

export interface LoadedAssets {
  character: GLTF | null;
  scene: GLTF | null;
  clothTexture: THREE.Texture | null;
  /** Human-readable status per slot, shown in the debug line. */
  status: Record<keyof AssetManifest, string>;
}

const BASE = `${import.meta.env.BASE_URL}assets/`;

export async function loadAssets(): Promise<LoadedAssets> {
  const result: LoadedAssets = {
    character: null,
    scene: null,
    clothTexture: null,
    status: { character: '暫代', scene: '暫代', clothTexture: '暫代' },
  };
  let manifest: AssetManifest;
  try {
    const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
    manifest = (await res.json()) as AssetManifest;
  } catch {
    return result;
  }
  const gltf = new GLTFLoader();
  const tryGLB = async (slot: 'character' | 'scene') => {
    const path = manifest[slot];
    if (!path) return;
    try {
      result[slot] = await gltf.loadAsync(BASE + path);
      result.status[slot] = path;
    } catch (e) {
      console.warn(`[assets] ${slot} 載入失敗，改用暫代：`, e);
      result.status[slot] = '載入失敗，暫代';
    }
  };
  const tryTexture = async () => {
    if (!manifest.clothTexture) return;
    try {
      result.clothTexture = await new THREE.TextureLoader().loadAsync(BASE + manifest.clothTexture);
      result.status.clothTexture = manifest.clothTexture;
    } catch (e) {
      console.warn('[assets] clothTexture 載入失敗，改用暫代：', e);
      result.status.clothTexture = '載入失敗，暫代';
    }
  };
  await Promise.all([tryGLB('character'), tryGLB('scene'), tryTexture()]);
  return result;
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
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
  });
}
