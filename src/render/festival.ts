import * as THREE from 'three';
import {
  BASKET, COLUMNS, EDGE, LINE, PATCH, PATCHES, RUN, after, atQuilt, beatNow, cellHere, cellOf, feastOn, festivalOn, guestsHere, inBasket, joined, quilt, solved, type Side,
} from '../game/festival';
import type { Game } from '../game/game';
import type { LevelData } from '../level/types';
import { ICONS } from '../ui/icons';
import { PALETTE, clothMaterial, plain } from './fabric';
import { FeastView } from './feast';
import { block, rope } from './sideRoutes';

/**
 * 廣場縫補節 (H01 §18.65), greybox until Codex's `festival_*`: the great quilt on its bar over level 4's
 * yard, eight patches with the stations' badges, the red line that runs on where two neighbours fit,
 * and the basket of what is still to be sewn. Built the first time it is needed.
 */
const Z = -0.5;
const WIDE = PATCH * 4;
const HIGH = PATCH * 2;
const MID = (COLUMNS[0] + COLUMNS[3]) / 2;
/** Underside of the deck above: the ropes go up behind it. */
const DECK = 2.92;
/** Fronts along the top, the lining along the bottom. */
const CLOTH: Record<number, [base: string, accent: string]> = {
  1: ['#c9a45c', '#e8d3a0'], 2: ['#b5653f', '#e2a878'], 3: ['#c26a62', '#efb7a4'], 4: ['#a8823a', '#e6c883'],
  5: ['#2f7f86', '#7fc4c0'], 6: ['#34549a', '#8fb0e6'], 7: ['#3a4577', '#a3a9dd'], 8: ['#5a4d8c', '#c3b2e6'],
};
const EDGE_AT: Record<Side, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, 1], down: [0, -1] };
const DULL = '#a03c34';
const BRIGHT = '#ff5038';

interface Patch {
  group: THREE.Group;
  /** The line's half towards its way in, and its way out; and the loose end at each. */
  cloth: THREE.MeshStandardMaterial;
  ends: Record<'from' | 'to', { line: THREE.MeshBasicMaterial; loose: THREE.Object3D }>;
}

export class FestivalView {
  private root?: THREE.Group;
  private readonly hung = new THREE.Group();
  private readonly patches = new Map<number, Patch>();
  private readonly pile = new Map<number, THREE.Object3D>();
  private readonly ring = new THREE.Group();
  private readonly gold = new THREE.MeshBasicMaterial({ color: '#ffd97a', transparent: true });
  private ropes: THREE.Object3D[] = [];
  private near = 0;
  /** The closing words: drawn back to take in the whole yard. */
  private back = 0;
  private basket = new THREE.Group();
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly feast = new FeastView(this.calm);
  /** What is being said at the feast. */
  caption = '';

  constructor(private readonly level: LevelData, private readonly scene: THREE.Scene) {}

  private patch(n: number, loader: THREE.TextureLoader): Patch {
    const group = new THREE.Group();
    const [base, accent] = CLOTH[n];
    const cloth = clothMaterial({ base, accent, cell: 5, border: PALETTE.thread });
    cloth.emissive.set(base);
    cloth.emissiveIntensity = 0;
    group.add(block(PATCH - 0.03, PATCH - 0.03, 0.03, cloth, 0, 0, 0));
    const half = (side: Side) => {
      const [x, y] = EDGE_AT[side];
      const line = new THREE.MeshBasicMaterial({ color: DULL });
      const reach = PATCH / 2;
      const m = new THREE.Mesh(new THREE.BoxGeometry(x ? reach + 0.02 : 0.042, y ? reach + 0.02 : 0.042, 0.014), line);
      m.position.set((x * reach) / 2, (y * reach) / 2, 0.024);
      // A loose end hangs off the edge until the neighbour takes it.
      const loose = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 4, 8), line);
      loose.position.set(x * (reach - 0.02) + (y ? 0.03 : 0), y * (reach - 0.04) - 0.06, 0.05);
      loose.rotation.z = x * 0.35 + (y ? 0.5 : 0);
      group.add(m, loose);
      return { line, loose };
    };
    const ends = { from: half(LINE[n].from), to: half(LINE[n].to) };
    const map = loader.load(`${import.meta.env.BASE_URL}assets/stations/${ICONS[n - 1]}`);
    map.colorSpace = THREE.SRGBColorSpace;
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map, transparent: true }));
    badge.position.z = 0.045;
    group.add(badge);
    return { group, cloth, ends };
  }

  private build(): THREE.Group {
    const root = (this.root = new THREE.Group());
    root.name = 'festival';
    // Its own origin: the middle of the quilt's lower edge.
    this.hung.position.set(MID, EDGE.down, Z);
    this.hung.add(block(WIDE + 0.12, HIGH + 0.12, 0.03, plain('#54262c'), 0, HIGH / 2, -0.03));
    for (const cell of PATCHES) {
      const { col, row } = cellOf(cell);
      this.hung.add(block(PATCH - 0.07, PATCH - 0.07, 0.01, plain('#3c1d26'), COLUMNS[col] - MID, PATCH * (row + 0.5), -0.01));
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, WIDE + 0.34, 12), plain(PALETTE.honey));
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, HIGH + 0.1, 0);
    bar.castShadow = true;
    this.hung.add(bar);
    this.ropes = [-1, 1].map((d) => {
      const r = rope([d * (WIDE / 2 + 0.08), 0, 0], [d * (WIDE / 2 + 0.08), 1, 0], 0.016);
      this.hung.add(r);
      return r;
    });
    const loader = new THREE.TextureLoader();
    for (const n of PATCHES) {
      const p = this.patch(n, loader);
      this.patches.set(n, p);
      root.add(p.group);
    }
    for (const d of [-1, 1])
      this.ring.add(
        new THREE.Mesh(new THREE.BoxGeometry(PATCH + 0.04, 0.035, 0.02), this.gold).translateY((d * PATCH) / 2),
        new THREE.Mesh(new THREE.BoxGeometry(0.035, PATCH + 0.04, 0.02), this.gold).translateX((d * PATCH) / 2),
      );
    root.add(this.ring);
    // The basket, open towards the front, with what is left in it folded upright.
    const basket = this.basket;
    const side = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.19, 0.24, 20, 1, true),
      Object.assign(clothMaterial({ base: '#b9824a', accent: '#8a5a2e', cell: 4, border: '#8a5a2e' }), { side: THREE.DoubleSide }),
    );
    side.position.y = 0.12;
    side.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.022, 8, 24), plain('#8a5a2e'));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.24;
    basket.add(side, rim);
    PATCHES.forEach((n, i) => {
      const roll = block(0.09, 0.26, 0.06, clothMaterial({ base: CLOTH[n][0], accent: CLOTH[n][1], cell: 3 }), -0.14 + (i % 4) * 0.093, 0.23 + 0.03 * (i % 3), i < 4 ? -0.06 : 0.05);
      roll.rotation.z = 0.12 * ((i % 3) - 1);
      this.pile.set(n, roll);
      basket.add(roll);
    });
    basket.position.set(BASKET.x, BASKET.y, -0.3);
    root.add(basket, this.hung, this.feast.lamps, this.feast.yard);
    this.scene.add(root);
    return root;
  }

  /** Closer while at the quilt: moves the camera's `target` and returns its zoom. */
  frame(game: Game, target: THREE.Vector3, zoom: number, dt: number): number {
    if (!this.level.delivery) return zoom;
    this.near += ((atQuilt(game) ? 1 : 0) - this.near) * Math.min(1, dt * 3);
    const calm = this.calm.matches;
    const away = beatNow(game)?.last && !calm ? 1 : 0;
    this.back += (away - this.back) * Math.min(1, dt * (away ? 0.9 : 2));
    if (this.near < 0.002) return zoom;
    // With company the middle of the picture is the whole row, up to the lanterns.
    const [x, y, z] = guestsHere(game) ? [3.7, 1.75, 1.5 - 0.35 * this.back] : [3.1, 1.5, 1.5];
    target.set(target.x + (x - target.x) * this.near, target.y + (y - target.y) * this.near, target.z);
    return zoom + (z - zoom) * this.near;
  }

  update(game: Game, dt: number): void {
    this.caption = '';
    if (!this.level.delivery) return;
    const on = festivalOn(game);
    if (this.root) this.root.visible = on;
    if (!on) return;
    if (!this.root) this.build();
    const s = game.state;
    const q = quilt(game);
    const u = q.lift * q.lift * (3 - 2 * q.lift);
    const edge = EDGE.down + (EDGE.up - EDGE.down) * u;
    this.hung.position.y = edge;
    for (const r of this.ropes) {
      const len = DECK - edge - HIGH - 0.1;
      r.scale.y = len;
      r.position.y = HIGH + 0.1 + len / 2;
    }
    const done = solved(q);
    this.feast.update(game, dt);
    this.feast.lamps.visible = done && q.lift === 1;
    this.basket.visible = game.quests.festival !== 'done';
    this.caption = beatNow(game)?.text ?? '';
    const ran = feastOn(game) ? (q.feast - RUN.from) / RUN.each : -1;
    const beat = 0.5 + 0.5 * Math.sin(s.uiTime * 4);
    for (const [n, { group, cloth, ends }] of this.patches) {
      const cell = q.cells.indexOf(n, 1);
      group.visible = cell > 0 || q.hand === n;
      if (!group.visible) continue;
      if (cell > 0) {
        const { col, row } = cellOf(cell);
        group.position.set(COLUMNS[col], edge + PATCH * (row + 0.5), Z + 0.02);
        group.scale.setScalar(1);
      } else {
        const p = s.player;
        group.position.set(p.x + p.facing * 0.2, p.y + 0.36, 0.3);
        group.scale.setScalar(0.5);
      }
      // The line runs round from 01: a patch flares as it passes and keeps a little of it.
      const since = ran - (n - 1);
      const lit = !done || (ran >= 0 && since < 0) ? 0 : ran >= 0 ? 0.16 + 0.75 * Math.max(0, 1 - since / 2.5) : 0.16;
      cloth.emissiveIntensity = this.calm.matches ? Math.min(lit, 0.16) : lit;
      const before = PATCHES.find((k) => after(k) === n)!;
      for (const [end, fits] of [['from', cell > 0 && joined(q, before)], ['to', cell > 0 && joined(q, n)]] as const) {
        ends[end].line.color.set(fits ? BRIGHT : DULL);
        if (done) ends[end].line.color.lerp(new THREE.Color('#ffb08a'), 0.35 * beat);
        ends[end].loose.visible = !fits;
      }
    }
    const left = inBasket(q);
    for (const [n, o] of this.pile) o.visible = left.includes(n);
    const at = done ? 0 : cellHere(game);
    this.ring.visible = !!at && (!!q.hand || !!q.cells[at]);
    if (this.ring.visible) {
      const { col, row } = cellOf(at);
      this.ring.position.set(COLUMNS[col], edge + PATCH * (row + 0.5), Z + 0.07);
      this.gold.opacity = 0.65 + 0.35 * beat;
    }
  }
}
