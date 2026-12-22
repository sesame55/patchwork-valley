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

/**
 * What changes once a letter arrives (H01 §18.42), greybox until Codex's `letter_*_change` nodes:
 * 06 one more dyed cloth on the beam, 03 the flowered sheet on the line, 01 the unopened letter and
 * an unlit lamp on a window sill. There at once on a revisit; unrolls when delivered in front of you.
 */
const CHANGES: Record<string, { letter: string; at: [number, number, number]; build: () => THREE.Group }> = {
  'bellows-dyehouse': { letter: 'letter-blue', at: [3.06, 4.02, -0.95], build: buildDusk },
  'laundry-lane': { letter: 'letter-three', at: [4.56, 2.78, -0.72], build: buildSheet },
  'old-sheet-valley': { letter: 'letter-home', at: [5.08, 2.86, -1.2], build: buildSill },
};
const UNROLL = 0.9;

/** Cloth hanging from its top edge, one colour per row, with soft folds. */
function hanging(w: number, h: number, colorAt: (v: number) => THREE.Color): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 24, 16);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = 0.5 - pos.getY(i) / h;
    pos.setZ(i, 0.022 * Math.sin((pos.getX(i) / w) * Math.PI * 5) * (0.4 + 0.6 * v));
    colorAt(v).toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.translate(0, -h / 2, 0);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
}

function pegs(g: THREE.Group, w: number): void {
  for (const x of [-w * 0.4, w * 0.4]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.1, 0.03), std('#c98a4b'));
    p.position.set(x, 0, 0.035);
    g.add(p);
  }
}

/** 「洗到第七次，顏色才像傍晚的河」: deep blue down to a last strip of evening light. */
function buildDusk(): THREE.Group {
  const g = new THREE.Group();
  const stops = ['#24406f', '#3a6496', '#6f8fb4', '#e2a27a'].map((c) => new THREE.Color(c));
  const cloth = hanging(0.6, 0.98, (v) => {
    const t = Math.max(0, Math.min(2.999, v * 3)); // the top row rounds to just under 0
    return stops[Math.floor(t)].clone().lerp(stops[Math.floor(t) + 1], t % 1);
  });
  g.add(cloth);
  pegs(g, 0.6);
  return g;
}

function buildSheet(): THREE.Group {
  const g = new THREE.Group();
  const w = 0.6;
  g.add(hanging(w, 0.92, () => new THREE.Color('#f1dcc0')));
  const petal = new THREE.CircleGeometry(0.032, 12);
  const heart = new THREE.CircleGeometry(0.024, 12);
  const red = std('#c8493c');
  const blue = std('#4f74a8');
  const gold = std('#e9b53b');
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 3 - (row % 2); col++) {
      const f = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const m = new THREE.Mesh(petal, (row + col) % 2 ? blue : red);
        m.position.set(0.042 * Math.cos((k * 2 * Math.PI) / 5), 0.042 * Math.sin((k * 2 * Math.PI) / 5), 0);
        f.add(m);
      }
      const c = new THREE.Mesh(heart, gold);
      c.position.z = 0.004;
      f.add(c);
      f.position.set((col - (2 - (row % 2)) / 2) * 0.19, -0.14 - row * 0.21, 0.035);
      g.add(f);
    }
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 6), std('#f0e2c0'));
  line.rotation.z = Math.PI / 2;
  g.add(line);
  pegs(g, w);
  return g;
}

/** The letter leaning unopened against the window, a crooked window drawn on it; the lamp stays dark. */
function buildSill(): THREE.Group {
  const g = new THREE.Group();
  const letter = new THREE.Group();
  letter.add(new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.012), std('#f6ecd6')));
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), std('#7a4a34'));
  win.position.z = 0.008;
  win.rotation.z = 0.25;
  letter.add(win);
  letter.position.set(-0.06, 0.065, 0);
  letter.rotation.set(-0.15, 0, 0.06);
  const lamp = new THREE.Group();
  lamp.name = 'home_lamp';
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.025, 12), std('#6b4a2e'));
  foot.position.y = 0.012;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.1, 12), std('#59626e'));
  glass.position.y = 0.075;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.04, 12), std('#6b4a2e'));
  cap.position.y = 0.145;
  lamp.add(foot, glass, cap);
  lamp.position.set(0.1, 0, 0.01);
  g.add(letter, lamp);
  return g;
}

export class LetterChange {
  private readonly root?: THREE.Group;
  private readonly letter: string = '';
  private readonly hangs: boolean = false;
  /** 0 hidden – 1 fully there; undefined until the first frame says whether it was there already. */
  private shown?: number;

  constructor(level: LevelData, parent: THREE.Object3D) {
    const c = CHANGES[level.id];
    if (!c) return;
    this.letter = c.letter;
    this.hangs = c.letter !== 'letter-home';
    this.root = c.build();
    this.root.name = c.letter.replace('-', '_') + '_change';
    this.root.position.set(...c.at);
    this.root.visible = false;
    parent.add(this.root);
  }

  update(game: Game, dt: number): void {
    if (!this.root) return;
    const there = game.quests[this.letter] === 'done';
    this.shown = there ? Math.min(1, (this.shown ?? 1) + dt / UNROLL) : 0;
    this.root.visible = this.shown > 0;
    const e = 1 - (1 - this.shown) ** 3;
    if (this.hangs) {
      this.root.scale.y = Math.max(0.01, e);
      this.root.rotation.x = 0.05 * Math.sin(game.state.uiTime * 1.3);
    } else this.root.scale.setScalar(Math.max(0.01, e));
  }
}
