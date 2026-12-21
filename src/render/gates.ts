import type { Scene, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DOORS, doorBlocked } from '../game/doors';
import type { Game } from '../game/game';

/**
 * Door models by door id: file, x, z. 02↔03 and 03↔04 (shop-east, lane-west, lane-east, plaza-west)
 * have none yet (H01 §18.24): their doors work without one, with the HTML sign only.
 */
const models: Record<string, readonly [string, number, number]> = {
  'valley-east': ['valley_gate', 5.32, 0.14],
  'shop-west': ['shop_gate', -5.3, -0.38],
};

// Optional scenery only. DoorSense remains the authority on traversal.
export function mountGate(scene: Scene, game: Game, finished: () => ReadonlySet<string>) {
  const doors = DOORS.filter(d => d.level === game.level.id && Object.hasOwn(models, d.id));
  if (!doors.length) return;
  const lamps: { door: (typeof doors)[number]; lamp?: Object3D }[] = doors.map(door => ({ door }));
  for (const entry of lamps) {
    const [file, x, z] = models[entry.door.id];
    new GLTFLoader().load(import.meta.env.BASE_URL + 'assets/models/' + file + '.glb', ({scene: root}) => {
      root.position.set(x, entry.door.zone.y, z);
      entry.lamp = root.getObjectByName('door_lamp');
      if (entry.lamp) entry.lamp.visible = false;
      scene.add(root);
    }, undefined, e => console.warn(file, e));
  }
  return (busy: boolean) => {
    for (const { door, lamp } of lamps)
      if (lamp) lamp.visible = !busy && !game.state.layer && !game.state.layerMove && !doorBlocked(game, door, finished());
  };
}
