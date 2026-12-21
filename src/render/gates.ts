import type { Scene, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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

// Optional scenery only. DoorSense remains the authority on traversal.
export function mountGate(scene: Scene, game: Game, finished: () => ReadonlySet<string>) {
  const doors = DOORS.filter(d => d.level === game.level.id && Object.hasOwn(models, d.id));
  if (!doors.length) return;
  const lamps: { door: (typeof doors)[number]; lamp?: Object3D }[] = doors.map(door => ({ door }));
  let replaceLane = false;
  for (const entry of lamps) {
    const [file, x, z] = models[entry.door.id];
    new GLTFLoader().load(import.meta.env.BASE_URL + 'assets/models/' + file + '.glb', ({scene: root}) => {
      root.position.set(x, entry.door.zone.y, z);
      entry.lamp = root.getObjectByName('door_lamp');
      if (entry.lamp) entry.lamp.visible = false;
      scene.add(root);
      if (entry.door.id === 'lane-east') replaceLane = true;
    }, undefined, e => console.warn(file, e));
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
