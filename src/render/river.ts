import * as THREE from 'three';
import type { Game } from '../game/game';
import { DRIFT_SECONDS, FINALE, FINALE_WORDS, SPOTS, finaleOn, onWater } from '../game/river';
import { BLANK } from '../game/stray';
import type { LevelData } from '../level/types';
import { haloTexture } from './look';

/**
 * 放河燈 (H01 §18.63), greybox until Codex's `stray_boat` and `stray_windows`: paper boats let down on a
 * red line, drifting in between the river's cut-out waves to the far edge, where their lamps stay; and
 * the houses' windows that light up for them. Built the first time a boat is set down.
 */
const smooth = (a: number, b: number, t: number) => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Paper, its fold, and the place among the far lights. */
const BOATS: Record<string, { paper: string; mark: string; x: number }> = {
  'stray-bridge': { paper: '#e2c88e', mark: '#d2583f', x: -1.2 },
  'stray-button': { paper: '#d2854a', mark: '#7c3f2b', x: -0.42 },
  'stray-indigo': { paper: '#5577c4', mark: '#2f4a94', x: 0.4 },
  [BLANK]: { paper: '#ffffff', mark: '#ffffff', x: 1.2 },
};
/** The river's cut-out waves, front to back: a boat rides just behind each crest. */
const CRESTS: [z: number, y: number][] = [[0.6, 0.02], [0.37, 0.18], [-0.17, 0.46], [-0.71, 0.75], [-1.25, 1.04], [-1.79, 1.33], [-2.0, 1.67]];
const FAR = CRESTS[CRESTS.length - 1];
const LINE_Z = 0.8;
/** Every window of the houses behind: pairs either side of a house's middle, two floors 0.6 apart. */
const HOUSES: [x: number, sill: number][] = [[-6.04, 1.17], [-4.53, 0.76], [-3.02, 1.44], [-1.51, 0.56], [0, 1.55], [1.51, 0.56], [3.02, 1.44], [4.53, 0.76], [6.04, 1.17]];

function surface(z: number): number {
  for (let i = 1; i < CRESTS.length; i++) {
    const [z0, y0] = CRESTS[i - 1];
    const [z1, y1] = CRESTS[i];
    if (z >= z1) return lerp(y0, y1, Math.min(1, Math.max(0, (z0 - z) / (z0 - z1))));
  }
  return FAR[1];
}

/** A folded paper boat, 0.42 long, its base at the origin. */
function paperBoat(paper: string, mark: string): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: paper, roughness: 0.9, side: THREE.DoubleSide, flatShading: true, emissive: paper, emissiveIntensity: 0.06 });
  const shape = (points: [number, number, number][], faces: number[]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.flat()), 3));
    geo.setIndex(faces);
    const out = geo.toNonIndexed();
    out.computeVertexNormals();
    return new THREE.Mesh(out, m);
  };
  // Keel ends, gunwale ends, the wide middle; and the fold standing up in it.
  g.add(shape(
    [[-0.12, 0, 0], [0.12, 0, 0], [-0.21, 0.13, 0], [0.21, 0.13, 0], [0, 0.1, 0.09], [0, 0.1, -0.09]],
    [0, 1, 4, 0, 4, 2, 1, 3, 4, 0, 5, 1, 0, 2, 5, 1, 5, 3],
  ));
  g.add(shape([[-0.1, 0.05, 0], [0.1, 0.05, 0], [0, 0.23, 0]], [0, 1, 2]));
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), new THREE.MeshBasicMaterial({ color: mark }));
  dot.position.set(0, 0.12, 0.005);
  g.add(dot);
  return g;
}

interface Boat {
  group: THREE.Group;
  flame: THREE.Mesh;
  halo: THREE.Sprite;
}

export class RiverView {
  caption = '';
  /** The cloth over the picture, 0..1: a seen-again ending comes and goes under it, and so do still cuts. */
  veil = 0;
  private leaving = 0;
  private running = false;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private root?: THREE.Group;
  private readonly boats = new Map<string, Boat>();
  private readonly lines = new Map<string, THREE.Mesh>();
  private readonly panes: { material: THREE.MeshBasicMaterial; order: number }[] = [];
  /** How far the camera has opened out to hold both the hung boards and the water. */
  private open = 0;
  /** The ending's rise, 0..1: the camera also looks down more, over the raft, to the four lights. */
  lift = 0;

  constructor(private readonly level: LevelData, private readonly scene: THREE.Scene) {}

  private build(): THREE.Group {
    const root = (this.root = new THREE.Group());
    root.name = 'stray_river';
    const glow = haloTexture();
    for (const [id, b] of Object.entries(BOATS)) {
      const group = paperBoat(b.paper, b.mark);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffc45a' }));
      flame.scale.y = 1.5;
      flame.position.set(0.07, 0.16, 0.05);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: '#ff8a26', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      halo.position.set(0.07, 0.17, 0.09);
      group.add(flame, halo);
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 6), new THREE.MeshBasicMaterial({ color: '#d63d32' }));
      this.boats.set(id, { group, flame, halo });
      this.lines.set(id, line);
      root.add(group, line);
    }
    // One more wave at the back for them to rest on, in front of the houses' feet.
    const wave = new THREE.Shape();
    wave.moveTo(-2.3, 0.9);
    const N = 40;
    for (let i = 0; i <= N; i++) wave.lineTo(-2.3 + (4.6 * i) / N, 1.68 + 0.035 * Math.sin(i * 0.55));
    wave.lineTo(2.3, 0.9);
    const water = new THREE.Mesh(new THREE.ShapeGeometry(wave), new THREE.MeshBasicMaterial({ color: '#1c5563' }));
    water.position.z = -1.93;
    root.add(water);
    const mid = HOUSES.length >> 1;
    const pane = new THREE.PlaneGeometry(0.2, 0.26);
    HOUSES.forEach(([x, sill], i) => {
      for (const dx of [-0.29, 0.29])
        for (const floor of [0, 1]) {
          const material = new THREE.MeshBasicMaterial({ color: '#ffc766', transparent: true, opacity: 0 });
          const halo = new THREE.MeshBasicMaterial({ map: glow, color: '#ff9c3e', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
          const at = new THREE.Vector3(x + dx, sill + 0.16 + floor * 0.605, -2.07);
          const lit = new THREE.Mesh(pane, material);
          lit.position.copy(at);
          const around = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), halo);
          around.position.copy(at).setZ(-2.06);
          root.add(lit, around);
          // From the river outwards, one side and the other in turn.
          const order = Math.abs(i - mid) * 4 + (dx > 0 ? 1 : 0) + (1 - floor) * 2;
          this.panes.push({ material, order }, { material: halo, order });
        }
    });
    this.scene.add(root);
    return root;
  }

  /** Under the veil at the start and end: always when seen again, and in place of the camera's rise with reduced motion. */
  private cover(game: Game, dt: number): void {
    const { finale: f, back } = game.state.river;
    if (f >= 0) {
      this.running = !!back || this.calm.matches;
      const rise = this.calm.matches ? smooth(0.6, 1, f) * (1 - smooth(1.5, 2, f)) : 0;
      this.veil = !this.running ? 0 : Math.max(rise, back ? 1 - smooth(0.4, 1.1, f) : 0, smooth(FINALE.SECONDS - 0.5, FINALE.SECONDS - 0.1, f));
      this.leaving = this.running ? 1.4 : 0;
    } else {
      this.leaving = Math.max(0, this.leaving - dt * 1.4);
      this.veil = Math.min(1, this.leaving);
    }
  }

  update(game: Game, dt: number): void {
    this.caption = '';
    if (!this.level.ferry) return;
    this.cover(game, dt);
    const calm = this.calm.matches;
    const on = game.state.won && game.state.roaming && Object.keys(BOATS).some((id) => onWater(game, id));
    if (this.root) this.root.visible = on;
    if (!on) return;
    const root = this.root ?? this.build();
    root.visible = true;
    const s = game.state;
    for (const [id, { group, halo }] of this.boats) {
      const line = this.lines.get(id)!;
      group.visible = onWater(game, id);
      line.visible = false;
      if (!group.visible) continue;
      const lane = BOATS[id].x;
      const trip = s.river.afloat[id];
      const from = trip && SPOTS.find((x) => x.id === trip.from)!;
      const seed = lane * 5;
      const bob = calm ? 0 : Math.sin(s.uiTime * 1.5 + seed);
      let small = 0.55;
      let turn = 0;
      // Reduced motion: it is simply there, far out, its light coming up.
      const shown = calm && trip ? smooth(0.3, 2, trip.t) : 1;
      group.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!m) return;
        m.transparent = o === halo || shown < 1;
        m.opacity = shown;
      });
      if (!calm && from && trip.t < from.lower) {
        const u = smooth(0, from.lower, trip.t);
        const y = lerp(from.y + 0.12, 0.04, u);
        group.position.set(from.x, y, LINE_Z);
        turn = 0.09 * Math.sin(trip.t * 3.2) * (1 - u);
        small = 1;
        line.visible = true;
        const top = from.y + 0.5;
        line.position.set(from.x, (top + y + 0.2) / 2, LINE_Z);
        line.scale.y = top - y - 0.2;
      } else {
        const u = from && !calm ? Math.min(1, (trip.t - from.lower) / DRIFT_SECONDS) : 1;
        const e = smooth(0, 1, u);
        const z = u <= 0 ? LINE_Z : lerp(LINE_Z, FAR[0], e);
        group.position.set(lerp(calm ? lane : (from?.x ?? lane), lane, smooth(0.1, 0.9, u)), surface(z) + 0.02 * bob, z);
        turn = calm ? 0 : 0.07 * Math.sin(s.uiTime * 1.1 + seed);
        small = lerp(1, 0.55, e);
      }
      group.rotation.z = turn;
      group.scale.setScalar(small);
      const flicker = calm ? 1 : 1 + 0.06 * Math.sin(s.uiTime * 7 + seed) + 0.04 * Math.sin(s.uiTime * 11.3 + seed);
      halo.scale.setScalar(((0.75 * flicker) / small) * lerp(1, 1.15, 1 - small));
    }
    // The windows: lit one by one in the ending, and from then on.
    const f = s.river.finale;
    const total = HOUSES.length * 4;
    const all = onWater(game, BLANK);
    const [a, b] = FINALE.WINDOWS;
    for (const p of this.panes) {
      const at = a + ((b - a) * p.order) / total;
      const v = !all ? 0 : f < 0 ? 1 : smooth(at, at + 0.5, f);
      p.material.opacity = v * (p.material.map ? 0.32 : 0.95);
    }
    if (f >= FINALE.WORDS[0] && f < FINALE.WORDS[1]) this.caption = FINALE_WORDS;
  }

  /** Moves the camera's `target` and returns its zoom: open for a boat let down from above; rising in the ending. */
  frame(game: Game, target: THREE.Vector3, zoom: number, dt: number): number {
    const f = game.state.river.finale;
    if (this.calm.matches) this.lift = f >= 1 ? 1 : 0;
    else this.lift = finaleOn(game) ? smooth(1.5, 8, f) : this.lift > 0.002 ? this.lift * Math.max(0, 1 - dt * 3) : 0;
    const trips = Object.values(game.state.river.afloat);
    const up = !this.calm.matches && game.state.player.y > 3.2 && trips.some((t) => t.t < 7.5 && t.from !== 'raft');
    this.open += ((up ? 1 : 0) - this.open) * Math.min(1, dt * 3);
    if (this.open > 0.002) {
      target.y = lerp(target.y, 2.65, this.open);
      zoom = lerp(zoom, 0.88, this.open);
    }
    if (this.lift) {
      target.set(lerp(target.x, 0, this.lift), lerp(target.y, 2.55, this.lift), target.z);
      zoom = lerp(zoom, 1.3, this.lift);
    }
    return zoom;
  }
}
