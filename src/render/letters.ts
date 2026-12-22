import * as THREE from 'three';
import { CARRIER, basketFull } from '../game/letters';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';

/**
 * 07's 取信籃 (H01 §18.41), greybox until `letter_basket` is delivered: a little basket on the left
 * bank with a line up to the hanging carrier. Taking the letters slides two envelopes down the line.
 */
const SLIDE = 1;
const std = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

export class LetterBasket {
  private readonly root?: THREE.Group;
  private readonly mail: THREE.Object3D[] = [];
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private slide = -1;
  private wasFull = false;

  constructor(level: LevelData, parent: THREE.Object3D) {
    const r = level.residents?.find((x) => x.id === CARRIER);
    if (!r?.from) return;
    const g = (this.root = new THREE.Group());
    g.name = 'letter_basket';
    const { x, y } = r.from;
    const z = -0.5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.95, 8), std('#7a5434'));
    post.position.set(x + 0.2, y + 0.475, z - 0.1);
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.13, 0.2, 14, 1, true), std('#b9824a'));
    (tub.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    tub.position.set(x + 0.2, y + 0.62, z);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 24), std('#a8453a'));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(x + 0.2, y + 0.72, z);
    this.to.set(x + 0.2, y + 0.9, z);
    this.from.set(r.at.x - 0.15, r.at.y - 0.45, r.at.z);
    const dir = this.to.clone().sub(this.from);
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, dir.length(), 6), std('#f0e2c0'));
    line.position.copy(this.from).addScaledVector(dir, 0.5);
    line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.add(post, tub, rim, line);
    for (const color of ['#7d93b8', '#efe6d2']) {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.015), std(color));
      const seal = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.02), std('#c23b30'));
      e.add(seal);
      e.visible = false;
      this.mail.push(e);
      g.add(e);
    }
    g.visible = false;
    parent.add(g);
  }

  update(game: Game, dt: number): void {
    if (!this.root) return;
    this.root.visible = game.finished;
    const full = basketFull(game);
    if (this.wasFull && !full) this.slide = 0;
    this.wasFull = full;
    if (this.slide < 0) return;
    this.slide += dt;
    this.mail.forEach((e, i) => {
      const t = (this.slide - i * 0.25) / SLIDE;
      e.visible = t > 0 && t < 1;
      const u = Math.max(0, Math.min(1, t));
      e.position.lerpVectors(this.from, this.to, u * u * (3 - 2 * u));
      e.position.y -= 0.09;
      e.rotation.z = 0.25 * Math.sin(t * 14);
    });
    if (this.slide > SLIDE + 0.25) this.slide = -1;
  }
}
