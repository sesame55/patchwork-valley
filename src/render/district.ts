import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Group } from 'three';
import type { Game } from '../game/game';

// H01 §18.17. Scenery only, with no new interaction targets or collision.
export function districtLife(parent: Group, id: string) {
  const lane = id === 'laundry-lane';
  if (!lane && id !== 'patchwork-plaza') return;
  const file = lane ? 'lane_life' : 'plaza_life';
  let animate: ((game: Game) => void) | undefined;
  new GLTFLoader().load(import.meta.env.BASE_URL + 'assets/models/' + file + '.glb', ({ scene }) => {
    const person = scene.getObjectByName(lane ? 'resident_lane-neighbor' : 'resident_plaza-tailor');
    if (!person) return;
    const face = person.getObjectByName('face');
    const hand = person.getObjectByName(lane ? 'sleeve_R' : 'sleeve_L');
    const lamp = scene.getObjectByName('door_lamp');
    if (lamp) lamp.visible = false;
    const cloth = [0, 1, 2].map(i => scene.getObjectByName('dry_patch_' + i));
    parent.add(scene);
    animate = game => {
      const { uiTime: t, player, toggles } = game.state;
      const dx = player.x - person.position.x;
      const near = Math.abs(dx) < 1.35 && Math.abs(player.y - person.position.y) < 0.45;
      person.rotation.y = near ? Math.max(-0.72, Math.min(0.72, dx)) : -0.32;
      if (face) face.rotation.x = 0.055 * Math.sin(t * 2.5) + (near ? 0 : 0.08);
      if (hand) hand.rotation.z = (lane ? 1 : -1) * (near ? 1.82 + Math.sin(t * 6) * 0.32 : 0.06);
      if (lamp) lamp.visible = !!toggles.sheet && !!toggles.pad;
      cloth.forEach((patch, i) => {
        if (patch) patch.rotation.x = 0.16 * Math.sin(t * 1.8 - i * 0.88);
      });
    };
  }, undefined, e => console.warn(file, e));
  return (game: Game) => animate?.(game);
}
