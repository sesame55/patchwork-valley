import type { Scene, Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DOORS, doorBlocked } from '../game/doors';
import type { Game } from '../game/game';

const models = {
  'valley-east': ['valley_gate', 5.32, 0.14],
  'shop-west': ['shop_gate', -5.3, -0.38],
} as const;

// Optional scenery only. DoorSense remains the authority on traversal.
export function mountGate(scene: Scene, game: Game, finished: () => ReadonlySet<string>) {
  const door = DOORS.find(d => d.level === game.level.id && Object.hasOwn(models, d.id));
  if (!door) return;
  const [file, x, z] = models[door.id as keyof typeof models];
  let lamp: Object3D | undefined;
  new GLTFLoader().load(import.meta.env.BASE_URL + 'assets/models/' + file + '.glb', ({scene: root}) => {
    root.position.set(x, door.zone.y, z);
    lamp = root.getObjectByName('door_lamp');
    if (lamp) lamp.visible = false;
    scene.add(root);
  }, undefined, e => console.warn(file, e));
  return (busy: boolean) => {
    if (lamp) lamp.visible = !busy && !game.state.layer && !game.state.layerMove && !doorBlocked(game, door, finished());
  };
}