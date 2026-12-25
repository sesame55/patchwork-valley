import * as THREE from 'three';
import type { Game } from '../game/game';
import { SLOTS, STRAYS, STRAY, asleep, sackThere, type SackSide } from '../game/stray';
import type { LevelData } from '../level/types';
import { ICONS } from '../ui/icons';
import { along, sorterRoute } from './basketTrail';

/**
 * 沒有地址的信, the sorting (H01 §18.62), greybox until Codex's `stray_sack` and `stray_slot_*`: two
 * sacks on the tray, a plate and a brass rim for each person's pigeonhole in the hall, the letters
 * that found theirs peeking out, and the sleeping postman's Zs. Built the first time it is needed.
 */
const std = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.88 });
const WALL = -1.9;
/** Over the head of whoever stands there. */
const PLATE_UP = 1.12;
const PAPER: Record<string, string> = { 'stray-wax': '#d9c79a', 'stray-flip': '#c98f6a', 'stray-oil': '#b9ad94', 'stray-iron': '#f3ead6' };

function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  return o;
}

function sack(cloth: string, band: string): THREE.Group {
  const g = new THREE.Group();
  const profile = [[0, 0], [0.13, 0.005], [0.165, 0.06], [0.155, 0.15], [0.09, 0.22], [0.06, 0.235], [0.1, 0.3]];
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 20),
    Object.assign(std(cloth), { side: THREE.DoubleSide }),
  );
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.016, 8, 18), std(band));
  tie.rotation.x = Math.PI / 2;
  tie.position.y = 0.235;
  // A letter on its front, so it reads as mail from afar.
  g.add(body, tie, box(0.13, 0.09, 0.012, std('#f3ead6'), 0, 0.11, 0.165), box(0.026, 0.026, 0.012, std(band), 0, 0.11, 0.174));
  return g;
}

function zed(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.font = '700 54px system-ui, sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = 8;
  x.strokeStyle = '#1b2742';
  x.fillStyle = '#fff3d2';
  x.strokeText('Z', 32, 34);
  x.fillText('Z', 32, 34);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

export class StrayView {
  private front?: THREE.Group;
  private readonly hall = new THREE.Group();
  private readonly sacks = {} as Record<SackSide, THREE.Group>;
  private readonly peeks = new Map<string, THREE.Object3D>();
  private readonly zeds: THREE.Mesh[] = [];
  private readonly at = new THREE.Vector3();

  constructor(private readonly level: LevelData, private readonly scene: THREE.Scene) {}

  private build(): THREE.Group {
    const front = (this.front = new THREE.Group());
    front.name = 'stray_front';
    this.hall.name = 'stray_hall';
    this.sacks.down = sack('#5f8f9c', '#1f4654');
    this.sacks.up = sack('#d8b57a', '#b8473a');
    front.add(this.sacks.down, this.sacks.up);
    for (let i = 0; i < 3; i++) this.zeds.push(zed());
    front.add(...this.zeds);
    const brass = new THREE.MeshStandardMaterial({ color: '#d9a94e', roughness: 0.4, metalness: 0.5 });
    const loader = new THREE.TextureLoader();
    for (const s of SLOTS) {
      const y = s.y + PLATE_UP;
      const map = loader.load(`${import.meta.env.BASE_URL}assets/stations/${ICONS[s.station - 1]}`);
      map.colorSpace = THREE.SRGBColorSpace;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map, transparent: true }));
      plate.position.set(s.x, y + 0.33, WALL + 0.045);
      this.hall.add(plate, box(0.36, 0.26, 0.02, std('#2a1c1a'), s.x, y, WALL));
      for (const d of [-1, 1])
        this.hall.add(box(0.03, 0.29, 0.05, brass, s.x + d * 0.18, y, WALL + 0.02), box(0.39, 0.03, 0.05, brass, s.x, y + d * 0.13, WALL + 0.02));
      const l = STRAYS.find((x) => x.slot === s.id);
      if (!l) continue;
      const letter = new THREE.Group();
      letter.add(box(0.24, 0.16, 0.014, std(PAPER[l.id]), 0, 0, 0), box(0.04, 0.04, 0.014, std('#b8473a'), 0, 0, 0.008));
      letter.position.set(s.x + 0.02, y - 0.03, WALL + 0.05);
      letter.rotation.z = -0.12;
      this.peeks.set(l.id, letter);
      this.hall.add(letter);
    }
    this.scene.add(front, this.hall);
    return front;
  }

  /** `depth`: how far into the hall the actor is (0 front … 1 back). */
  update(game: Game, depth: number): void {
    const SO = this.level.sorter;
    if (!SO) return;
    const on = asleep(game) || (game.quests[STRAY] === 'done' && game.finished);
    if (!on && !this.front) return;
    const front = this.front ?? this.build();
    front.visible = on && depth < 0.5;
    this.hall.visible = on && depth > 0;
    if (!on) return;
    const s = game.state;
    const reel = this.level.reel!;
    for (const way of ['down', 'up'] as const) {
      const o = this.sacks[way];
      const t = s.stray[way];
      // Before the shift they already wait on the tray.
      o.visible = sackThere(game, way) || (asleep(game) && !game.quests[STRAY]);
      if (!o.visible) continue;
      const route = sorterRoute(SO, reel.pad.maxX, way === 'up');
      if (t <= 0 || (way === 'up' && t >= 1)) o.position.copy(route[0]).add(this.at.set(way === 'up' ? 0.17 : -0.17, 0, 0));
      else if (t >= 1) o.position.set(SO.door.x, SO.door.y, -0.25);
      else along(route, t, o.position);
      o.rotation.z = t > 0 && t < 1 ? 0.16 * Math.sin(t * Math.PI * 4) * Math.sin(t * Math.PI) : 0;
    }
    for (const [id, o] of this.peeks) o.visible = game.quests[id] === 'done';
    const nap = asleep(game);
    this.zeds.forEach((z, i) => {
      const u = (s.uiTime * 0.32 + i / 3) % 1;
      z.visible = nap;
      z.position.set(0.62 + 0.4 * u + 0.05 * Math.sin(u * 9 + i), 3.62 + 0.7 * u, 0.1);
      z.scale.setScalar(0.55 + 0.6 * u);
      (z.material as THREE.MeshBasicMaterial).opacity = Math.min(1, u * 5, (1 - u) * 3);
    });
  }
}
