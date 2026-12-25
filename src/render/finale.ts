import type { Object3D } from 'three';
import { loadModel } from './models';
import type { Game } from '../game/game';
import { asleep } from '../game/stray';

type Frame = (game: Game, t: number) => void;
const ramp = (x: number) => Math.max(0, Math.min(1, x));

const files: Record<string, string> = { 'inverted-post': 'post_life', 'quilt-reverse': 'quilt_cast' };
export const finaleFile = (id: string) => (Object.hasOwn(files, id) ? `models/${files[id]}.glb` : undefined);

// Keep the original scene playable if the optional character file is unavailable.
export function attachFinale(props: Object3D, id: string): Frame | undefined {
  const post = id === 'inverted-post';
  const file = finaleFile(id);
  if (!file) return;
  let animate: Frame | undefined;
  void loadModel(file).then(gltf => {
    if (!gltf) return;
    const { scene } = gltf;
    if (post) {
      const carrier = scene.getObjectByName('resident_post-carrier');
      const stamp = scene.getObjectByName('postal_stamp');
      const hand = carrier?.getObjectByName('sleeve_R');
      if (!carrier || !stamp || !hand) return;
      stamp.visible = false;
      props.add(scene);
      animate = (game) => {
        const { state: s } = game;
        const { basket, practice } = s.sorter;
        const moving = basket === 'loop' || basket === 'down' || practice >= 0;
        const nap = asleep(game);
        carrier.rotation.z = Math.PI + (nap ? 0.09 * Math.sin(0.9 * s.uiTime) : 0.055 * Math.sin(2.4 * s.uiTime) - 0.16 * s.reel.anim);
        hand.rotation.z = moving || (props.userData.catching && !nap) ? 0.84 + 0.23 * Math.sin(7 * s.uiTime) : 0.08;
        stamp.visible = basket === 'delivered';
      };
      return;
    }
    const front = props.getObjectByName('ending_front');
    const child = front?.getObjectByName('ending_child');
    const kid = scene.getObjectByName('kid');
    const thread = scene.getObjectByName('seam_return');
    if (!front || !child || !kid || !thread) return;
    const names = ['neighbor','tailor','receiver','artisan'];
    const crew: { arm: Object3D; sign: number }[] = [];
    names.forEach((name, i) => {
      const anchor = props.getObjectByName('villager_' + i);
      const source = scene.getObjectByName(name);
      if (!anchor || !source) return;
      const sign = i === 1 ? -1 : 1;
      const arm = source.getObjectByName(name + '_sleeve_' + (sign > 0 ? 'R' : 'L'));
      if (!arm) return;
      anchor.clear();
      anchor.scale.setScalar(i % 2 ? 0.75 : 0.81);
      anchor.add(source);
      crew.push({ arm, sign });
      const guest = front.getObjectByName('neighbour_' + i);
      if (guest) {
        const copy = source.clone();
        const wave = copy.getObjectByName(name + '_sleeve_R');
        if (wave) wave.name = 'wave_' + i;
        guest.clear();
        guest.add(copy);
      }
    });
    child.clear();
    child.add(kid);
    child.scale.setScalar(0.98);
    for (const side of ['L', 'R']) {
      const arm = kid.getObjectByName('kid_arm_' + side);
      const foot = kid.getObjectByName('kid_boot_' + side);
      if (arm) arm.name = 'ending_child_arm_' + side;
      if (foot) foot.name = 'ending_child_foot_' + side;
    }
    front.add(thread);
    const waves = [0, 2].map(i => front.getObjectByName('wave_' + i));
    animate = ({state: s}, t) => {
      crew.forEach(({arm, sign}, i) => {
        arm.rotation.x = -0.74 + 0.36 * Math.sin(s.time * 6 + i);
        arm.rotation.z = sign * (0.12 + 0.22 * Math.sin(s.time * 6 + i));
      });
      if (!front.visible) return;
      waves.forEach((arm, i) => {
        if (arm) arm.rotation.z = 1.89 + 0.38 * Math.sin(7 * t + i * 2);
      });
      kid.position.y = t > 5.9 && t < 8 ? Math.abs(Math.sin(16 * (t - 5.9))) * 0.031 : 0;
      kid.rotation.x = 0.26 * ramp((t - 8) / 0.25) * (1 - ramp((t - 8.38) / 0.34));
      thread.children.forEach((o, i) => {
        const f = ramp((t - 10.06 - i * 0.048) / 0.12);
        o.visible = f > 0;
        o.scale.x = Math.max(0.001, f);
      });
    };
  });
  return (game, t) => animate?.(game, t);
}
