import { loadModel } from './models';
import type { Group } from 'three';
import type { Game } from '../game/game';
import { TAILOR_AT, guestsHere } from '../game/festival';

const models: Record<string, [string, string]> = {
  'laundry-lane': ['lane_life', 'resident_lane-neighbor'],
  'patchwork-plaza': ['plaza_life', 'resident_plaza-tailor'],
  'return-ferry': ['ferry_life', 'resident_ferry-receiver'],
  'bellows-dyehouse': ['dye_life', 'resident_dye-artisan'],
};
export const districtFile = (id: string) => (Object.hasOwn(models, id) ? `models/${models[id][0]}.glb` : undefined);

// H01 §18.17–18.18. Scenery only, with no new interaction targets or collision.
export function districtLife(parent: Group, id: string) {
  const lane = id === 'laundry-lane';
  const ferry = id === 'return-ferry';
  const dye = id === 'bellows-dyehouse';
  const file = districtFile(id);
  if (!file) return;
  const resident = models[id][1];
  const right = lane || ferry || dye;
  let animate: ((game: Game) => void) | undefined;
  void loadModel(file).then((gltf) => {
    if (!gltf) return;
    const { scene } = gltf;
    const person = scene.getObjectByName(resident);
    if (!person) return;
    const face = person.getObjectByName('face');
    const hand = person.getObjectByName(right ? 'sleeve_R' : 'sleeve_L');
    const lamp = scene.getObjectByName('door_lamp');
    if (lamp) lamp.visible = false;
    const cloth = [0, 1, 2].map(i => scene.getObjectByName('dry_patch_' + i));
    const seal = scene.getObjectByName('receipt_seal');
    if (seal) seal.visible = false;
    const swatches = dye ? Array.from({length: 7}, (_, i) => scene.getObjectByName('dip_' + i)) : [];
    const drops = dye ? [0, 1, 2].map(i => scene.getObjectByName('drop_' + i)) : [];
    parent.add(scene);
    const home = person.position.clone();
    animate = game => {
      // The tailor comes down to the yard for the 縫補節 (H01 §18.66).
      if (id === 'patchwork-plaza') {
        if (guestsHere(game)) person.position.set(TAILOR_AT.x, TAILOR_AT.y, -0.24);
        else person.position.copy(home);
      }
      const { uiTime: t, player, toggles } = game.state;
      const dx = player.x - person.position.x;
      const near = Math.abs(dx) < 1.35 && Math.abs(player.y - person.position.y) < 0.45;
      person.rotation.y = near ? Math.max(-0.72, Math.min(0.72, dx)) : -0.32;
      if (face) face.rotation.x = 0.055 * Math.sin(t * 2.5) + (near ? 0 : 0.08);
      if (hand) hand.rotation.z = (right ? 1 : -1) * (near ? 1.82 + Math.sin(t * 6) * 0.32 : 0.06);
      if (lamp) lamp.visible = !!toggles.sheet && !!toggles.pad;
      if (seal) seal.visible = game.state.ferry.basket === 'handed';
      swatches.forEach((patch, i) => {
        if (patch) patch.rotation.x = (0.09 + Math.min(2, game.state.reel.anim) * 0.11) * Math.sin(t * 2.1 - i * 0.73);
      });
      drops.forEach((drop, i) => {
        if (!drop) return;
        const u = (t * 0.56 + i * 0.37) % 1;
        drop.position.y = 3.83 - 3.39 * u * u;
        drop.scale.setScalar(Math.min(1, u * 8, (1 - u) * 15));
      });
      cloth.forEach((patch, i) => {
        if (patch) patch.rotation.x = 0.16 * Math.sin(t * 1.8 - i * 0.88);
      });
    };
  });
  return (game: Game) => animate?.(game);
}
