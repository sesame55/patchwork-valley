import * as THREE from 'three';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import { loadModel } from './models';

/**
 * The basket goes from hand to hand (H01 §18.60–18.61): 05's receiver, 06's dyer, 07's hanging postman
 * and, at the end of 08, the child. What is drawn here is only where it is on the way; the rules stay
 * in the game.
 */
const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const lerp = THREE.MathUtils.lerp;

/** 07: out of the chute, into the postman's hands, then across to the tray (seconds since coming in). */
export const CATCH = { DROP: [0.5, 1.1] as const, SWING: [1.9, 2.9] as const };
const CHUTE = new THREE.Vector3(0.12, 4.35, -1.1);
const HANDS = new THREE.Vector3(0.2, 3.3, -0.45);
export function caught(t: number, tray: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  if (t < CATCH.SWING[0]) {
    const u = Math.min(1, Math.max(0, (t - CATCH.DROP[0]) / (CATCH.DROP[1] - CATCH.DROP[0])));
    out.lerpVectors(CHUTE, HANDS, u * u);
    // Gives a little in the postman's hands.
    const s = t - CATCH.DROP[1];
    if (s > 0) out.y -= 0.09 * Math.sin(Math.min(1, s / 0.35) * Math.PI);
    return out;
  }
  const u = smooth(CATCH.SWING[0], CATCH.SWING[1], t);
  out.lerpVectors(HANDS, tray, u);
  out.y += 0.6 * Math.sin(Math.PI * u);
  return out;
}

/** 07: the way a basket or a sack slides: round the upper loop back to the tray, or down to the crooked door. */
export function sorterRoute(SO: NonNullable<LevelData['sorter']>, padX: number, up: boolean): THREE.Vector3[] {
  const d = SO.disc;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const tray = v(SO.tray.x, SO.tray.y + 0.05, -0.55);
  const start = [tray, v((padX + SO.tray.x) / 2, SO.tray.y + 1.1, -0.7), v(d.x, d.y, d.z + 0.3)];
  return up
    ? [...start, v(d.x - 1.5, d.y + 1.2, d.z), v(d.x, d.y + 2.4, d.z), tray]
    : [...start, v(SO.door.x - 0.4, SO.door.y + 0.35, d.z + 0.3), v(SO.door.x, SO.door.y + 0.2, -0.3)];
}

/** `t` 0–1 along a route, at an even speed. */
export function along(route: THREE.Vector3[], t: number, out: THREE.Vector3): THREE.Vector3 {
  const lens = route.slice(1).map((p, i) => p.distanceTo(route[i]));
  let left = t * lens.reduce((x, y) => x + y, 0);
  let i = 0;
  while (i < lens.length - 1 && left > lens[i]) left -= lens[i++];
  return out.lerpVectors(route[i], route[i + 1], Math.min(1, left / (lens[i] || 1)));
}

/** 07: sent through the crooked-window door it waits just outside, and leads the way out. */
export const PAST_DOOR = { x: 5.05, y: 0.42, z: -0.5, ahead: 0.5 };

/** 08: where it stands in the valley, and on the front where the child meets it. */
const VALLEY = { x: 1.2, y: 0.42, z: -0.62 };
const BRIDGE = { fromX: -2.3, toX: 0.72, y: 2.5, z: 0.12 };

const BASKET_08 = 'models/post_props.glb';
export const basketFile = (id: string) => (id === 'quilt-reverse' ? BASKET_08 : undefined);

/** 08 has no basket of its own: it borrows the one 07 sent. */
export class LastBasket {
  private readonly root = new THREE.Group();
  /** The window corner on its rim: the child takes it off for the bridge's rail. */
  private corner: THREE.Object3D[] = [];
  private stamp?: THREE.Object3D;

  constructor(scene: THREE.Object3D, id: string) {
    this.root.name = 'last_basket';
    this.root.visible = false;
    scene.add(this.root);
    const file = basketFile(id);
    if (!file) return;
    void loadModel(file).then((gltf) => {
      const from = gltf?.scene.getObjectByName('sort_basket');
      if (!from) return;
      const basket = from.clone();
      basket.position.set(0, 0, 0);
      basket.rotation.set(0, 0, 0);
      basket.visible = true;
      this.stamp = basket.getObjectByName('basket_postmark');
      this.corner = basket.children.filter((o) => o !== this.stamp && frontOnly(o));
      this.root.add(basket);
    });
  }

  /** `come`: seconds since it came in with the worker (< 0: it was here); `front`: the ending's time once turned over. */
  update(game: Game, come: number, front: number, clip: number, meet: readonly [number, number]): void {
    const s = game.state;
    if (!this.root.children.length) return;
    // Handed over at the end: gone on a revisit and while looking around.
    this.root.visible = front >= 0 || !s.won;
    if (this.stamp) this.stamp.visible = game.known.has('postmark-loop');
    for (const o of this.corner) o.visible = front < clip;
    const at = this.root.position;
    if (front >= 0) {
      const u = smooth(meet[0], meet[1], front);
      at.set(lerp(BRIDGE.fromX, BRIDGE.toX, u), BRIDGE.y + 0.05 * Math.abs(Math.sin(4 * Math.PI * u)), BRIDGE.z);
      return;
    }
    const u = come < 0 ? 1 : Math.min(1, come / 1.5);
    at.set(lerp(-1.1, VALLEY.x, smooth(0, 1, u)), VALLEY.y + 0.07 * Math.abs(Math.sin(3 * Math.PI * u)), VALLEY.z);
  }
}

/** Lies wholly on the basket's front face: the cloth corner and its window. */
function frontOnly(o: THREE.Object3D): boolean {
  const p = o.position.clone();
  o.position.set(0, 0, 0);
  const parent = o.parent;
  parent?.remove(o);
  const box = new THREE.Box3().setFromObject(o);
  o.position.copy(p);
  parent?.add(o);
  return !box.isEmpty() && box.min.z + p.z > 0.15;
}
