import { LEVELS } from '../level';
import type { LevelData } from '../level/types';
import { levelPaths, type AssetManifest } from './assets';
import { extraModels } from './extras';
import { modelLoads } from './models';

/**
 * Fetch the next station while you are still walking to its door (H01 §18.44), so the cloth between
 * two stations comes off sooner. The files only go into the browser's own cache: nothing is parsed or
 * kept here, and the next page asks for them as usual. Low priority, two at a time (what is finished
 * stays if you leave half-way), once per station, and not at all when the player saves data or the
 * line is very slow.
 */
const BASE = `${import.meta.env.BASE_URL}assets/`;
const AT_ONCE = 2;

/** Every file a station opens with, its scene first (the biggest). */
export function stationFiles(manifest: AssetManifest, level: LevelData): string[] {
  const p = levelPaths(manifest, level.id, level.usesAssetManifest);
  // Level 1's props bring their own 線團鼠.
  const companion = level.critter && !level.usesAssetManifest ? p.companion : null;
  return [...new Set([p.scene, p.props, ...extraModels(level), p.character, companion, manifest.clothTexture])].filter((f): f is string => !!f);
}

interface Line {
  saveData?: boolean;
  effectiveType?: string;
}
export const lineAllows = (c: Line | undefined): boolean => !c?.saveData && !/2g$/.test(c?.effectiveType ?? '');

const asked = new Set<string>();

export async function fetchAhead(levelId: string): Promise<void> {
  const level = LEVELS[levelId];
  if (!level || asked.has(levelId)) return;
  asked.add(levelId);
  if (!lineAllows((navigator as Navigator & { connection?: Line }).connection)) return;
  try {
    const manifest = (await (await fetch(`${BASE}manifest.json`)).json()) as AssetManifest;
    // What this page has loaded is in the cache already.
    const here = new Set(modelLoads().map((l) => l.file).concat(manifest.clothTexture ?? []));
    const files = stationFiles(manifest, level).filter((f) => !here.has(f));
    const next = async (): Promise<void> => {
      for (let f = files.shift(); f; f = files.shift()) {
        // Read to the end, or the browser may not keep it. One missing file must not stop the rest.
        await fetch(BASE + f, { priority: 'low' } as RequestInit).then((r) => r.arrayBuffer(), () => undefined);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
  } catch {
    // Offline or blocked: the next page loads as it always did.
  }
}
