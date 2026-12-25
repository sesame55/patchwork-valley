import type { LevelData } from '../level/types';
import { backLayerFile } from './backLayer';
import { basketFile } from './basketTrail';
import { districtFile } from './district';
import { finaleFile } from './finale';
import { foldFile } from './fold16';
import { gateFiles } from './gates';
import { residentFiles } from './residents';
import { jobFile } from './work17';

/**
 * The optional models a level uses beside its scene and mechanisms, asked of the modules that place
 * them, so main.ts can fetch them together with the rest and show the level once they are in.
 */
export function extraModels(level: LevelData): string[] {
  const files = [
    districtFile(level.id),
    finaleFile(level.id),
    basketFile(level.id),
    foldFile(level.id),
    jobFile(level.id),
    backLayerFile(level),
    ...gateFiles(level.id),
    ...residentFiles(level),
  ];
  return [...new Set(files.filter((f): f is string => !!f))];
}
