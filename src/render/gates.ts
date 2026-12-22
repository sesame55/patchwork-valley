import type { Scene, Object3D } from 'three';
import { loadModel } from './models';
import { DOORS, doorBlocked } from '../game/doors';
import type { Game } from '../game/game';

// H01 §18.28: signs and traversal remain independent of these models.
const models: Record<string, readonly [string, number, number]> = {
  'shop-east': ['shop_back_gate', 5.3, -.4],
  'lane-west': ['lane_west_gate', -5.7, -.4],
  'lane-east': ['lane_east_gate', 5.6, -.4],
  'plaza-west': ['plaza_west_gate', -5.75, -.4],
  'valley-east': ['valley_gate', 5.32, 0.14],
  'shop-west': ['shop_gate', -5.3, -0.38],
};

const fileOf = (door: string) => `models/${models[door][0]}.glb`;
const gated = (level: string) => DOORS.filter((d) => d.level === level && Object.hasOwn(models, d.id));
export const gateFiles = (level: string) => gated(level).map((d) => fileOf(d.id));

// Optional scenery only. DoorSense remains the authority on traversal.
export function mountGate(scene: Scene, game: Game, finished: () => ReadonlySet<string>) {
  const doors = gated(game.level.id);
  if (!doors.length) return;
  const lamps: { door: (typeof doors)[number]; lamp?: Object3D }[] = doors.map(door => ({ door }));
  let replaceLane = false;
  for (const entry of lamps) {
    const [, x, z] = models[entry.door.id];
    void loadModel(fileOf(entry.door.id)).then(gltf => {
      if (!gltf) return;
      const root = gltf.scene;
      root.position.set(x, entry.door.zone.y, z);
      root.userData.ownFinish = true; // fine work: no weave laid over it (render/look.ts)
      entry.lamp = root.getObjectByName('door_lamp');
      if (entry.lamp) entry.lamp.visible = false;
      scene.add(root);
      if (entry.door.id === 'lane-east') replaceLane = true;
    });
  }
  return (busy: boolean) => {
    if (replaceLane) {
      const old = scene.getObjectByName('lane_delivery');
      if (old) { old.visible = false; replaceLane = false; }
    }
    for (const { door, lamp } of lamps)
      if (lamp) lamp.visible = !busy && !game.state.layer && !game.state.layerMove && !doorBlocked(game, door, finished());
  };
}
