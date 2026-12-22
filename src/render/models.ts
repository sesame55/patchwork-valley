import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';

/**
 * The one place GLB files are loaded (H01 §18.32): the level's scene and mechanisms, residents, doors,
 * folds, tools. Every file is counted, so the loading screen can show progress and the debug panel
 * what loaded, how long it took and what failed.
 */
export interface ModelLoad {
  /** Path under public/assets/, e.g. models/valley_fold.glb. */
  file: string;
  state: 'loading' | 'done' | 'failed';
  /** 0–1 of this file, and its size once the server has said so (0: unknown). */
  part: number;
  bytes: number;
  ms: number;
}

const loader = new GLTFLoader();
const started = new Map<string, { log: ModelLoad; result: Promise<GLTF | null> }>();

/**
 * Load a GLB, or join the download already under way. Resolves to null when it fails (already warned
 * about), so optional art just keeps its placeholder. The scene is shared by everyone who asks for the
 * same file: clone it to place it twice.
 */
export function loadModel(file: string): Promise<GLTF | null> {
  const known = started.get(file);
  if (known) return known.result;
  const t0 = performance.now();
  const log: ModelLoad = { file, state: 'loading', part: 0, bytes: 0, ms: 0 };
  const end = (state: 'done' | 'failed') => {
    log.state = state;
    log.part = 1;
    log.ms = Math.round(performance.now() - t0);
  };
  const result = loader
    .loadAsync(`${import.meta.env.BASE_URL}assets/${file}`, (e) => {
      // A compressed response reports its packed size, so `loaded` can pass `total`.
      if (e.total > 0) log.bytes = e.total;
      if (e.total > 0) log.part = Math.min(0.95, e.loaded / e.total);
    })
    .then(
      (gltf) => (end('done'), gltf),
      (e) => {
        console.warn(`[models] ${file} 載入失敗，沿用暫代：`, e);
        end('failed');
        return null;
      },
    );
  started.set(file, { log, result });
  return result;
}

export const modelLoads = (): readonly ModelLoad[] => [...started.values()].map((x) => x.log);

/** How much of these downloads is in, 0–1, big files counting for more (unknown size: as 1 MB). */
export function loadedShare(loads: readonly ModelLoad[]): number {
  let sum = 0;
  let all = 0;
  for (const l of loads) {
    const w = l.bytes || 1e6;
    sum += w * l.part;
    all += w;
  }
  return all ? sum / all : 0;
}
