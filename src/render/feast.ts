import * as THREE from 'three';
import { CHAIR_X, COLUMNS, LAMPS, PATCH, YARD_Y, beatNow, guestsHere, lampKey, quilt } from '../game/festival';
import type { Game } from '../game/game';
import { PALETTE, plain } from './fabric';
import { loadModel } from './models';
import { block } from './sideRoutes';

/**
 * 廣場縫補節, the feast (H01 §18.66): five lanterns under the deck, one at each seam between the columns, the neighbours who come,
 * and the empty chair. People are copies of the models their own levels already use; the lanterns and
 * the chair are greybox until Codex's `festival_lantern_1…5` and `festival_chair`.
 */
interface Spot {
  file: string;
  node: string;
  /** Where they stand, and the side they come in from (0: let down from under the deck). */
  x: number;
  from: -1 | 0 | 1;
  arm: string;
}
const SPOTS: Record<string, Spot> = {
  kid: { file: 'models/valley_kid.glb', node: 'resident_valley-kid', x: 3.24, from: -1, arm: 'arm_R' },
  patcher: { file: 'models/patcher.glb', node: 'patcher', x: 2.82, from: -1, arm: 'SleeveL' },
  receiver: { file: 'models/ferry_life.glb', node: 'resident_ferry-receiver', x: 2.4, from: -1, arm: 'sleeve_R' },
  artisan: { file: 'models/dye_life.glb', node: 'resident_dye-artisan', x: 4.22, from: 1, arm: 'sleeve_R' },
  neighbor: { file: 'models/lane_life.glb', node: 'resident_lane-neighbor', x: 4.7, from: 1, arm: 'sleeve_R' },
  carrier: { file: 'models/post_life.glb', node: 'resident_post-carrier', x: 5.52, from: 0, arm: 'sleeve_R' },
};
const GUEST_Z = -0.24;
const LAMP_TOP = 2.74;
/** The carrier's feet, against the deck's underside, and where they wait out of sight. */
const HANG = { y: 2.9, up: 3.9 };

interface Guest {
  root: THREE.Object3D;
  spot: Spot;
  arm?: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
  play?: (name: string) => void;
  /** 0 → 1 on the way in. */
  come: number;
}

export class FeastView {
  readonly lamps = new THREE.Group();
  /** Stands in the yard. */
  readonly yard = new THREE.Group();
  private readonly lit: { glass: THREE.MeshStandardMaterial; halo: THREE.MeshBasicMaterial; on: number }[] = [];
  private readonly chair = new THREE.Group();
  private readonly guests = new Map<string, Guest>();
  private asked = false;

  constructor(private readonly calm: MediaQueryList) {
    const halo = glow();
    LAMPS.forEach((_, i) => {
      const g = new THREE.Group();
      g.name = `festival_lantern_${i + 1}`;
      const glass = new THREE.MeshStandardMaterial({ color: '#6b5648', emissive: '#ffb648', emissiveIntensity: 0, roughness: 0.6 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 12), glass);
      body.scale.y = 0.95;
      body.position.y = -0.17;
      const cap = (y: number) => new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 14), plain(PALETTE.brass)).translateY(y);
      const light = new THREE.MeshBasicMaterial({ map: halo, color: '#ffc870', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const h = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), light);
      h.position.set(0, -0.17, 0.1);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.3, 6), plain('#e9dcc0')).translateY(0.07);
      g.add(body, cap(-0.255), cap(-0.085), cord, h);
      // Between two badges, never over one.
      g.position.set(COLUMNS[0] + (i - 0.5) * PATCH, LAMP_TOP, 0);
      this.lamps.add(g);
      this.lit.push({ glass, halo: light, on: -1 });
    });
    // The chair nobody sits on: two crossed needles on its cushion.
    this.chair.name = 'festival_chair';
    const wood = plain('#8a5a33');
    this.chair.add(block(0.3, 0.035, 0.26, wood, 0, 0.2, 0), block(0.26, 0.04, 0.22, plain('#b8413a'), 0, 0.235, 0));
    for (const x of [-0.13, 0.13]) {
      this.chair.add(block(0.035, 0.2, 0.035, wood, x, 0.1, 0.1), block(0.035, 0.46, 0.035, wood, x, 0.23, -0.11));
    }
    this.chair.add(block(0.27, 0.05, 0.03, wood, 0, 0.43, -0.11), block(0.27, 0.04, 0.025, wood, 0, 0.33, -0.11));
    for (const d of [-1, 1]) {
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), plain('#e9e2d0'));
      needle.position.set(0, 0.29, 0.03 + d * 0.012);
      needle.rotation.z = d * 0.75;
      this.chair.add(needle);
    }
    this.chair.position.set(CHAIR_X, YARD_Y, -0.3);
    this.chair.visible = false;
    this.yard.add(this.chair);
  }

  /** Ask for the people while the last patches are being sewn, so nobody is late. */
  private call(): void {
    if (this.asked) return;
    this.asked = true;
    for (const [id, spot] of Object.entries(SPOTS))
      void loadModel(spot.file).then((gltf) => {
        const source = gltf?.scene.getObjectByName(spot.node);
        if (!gltf || !source) return;
        const person = source.clone();
        person.position.set(0, 0, 0);
        person.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = true;
        });
        const root = new THREE.Group();
        root.add(person);
        root.visible = false;
        this.yard.add(root);
        const guest: Guest = { root, spot, arm: person.getObjectByName(spot.arm), come: 0 };
        if (gltf.animations.length) {
          const mixer = (guest.mixer = new THREE.AnimationMixer(root));
          let now: THREE.AnimationAction | undefined;
          guest.play = (name) => {
            const clip = gltf.animations.find((c) => c.name === name);
            const next = clip && mixer.clipAction(clip);
            if (!next || next === now) return;
            now?.fadeOut(0.15);
            now = next.reset().fadeIn(0.15).play();
          };
        }
        this.guests.set(id, guest);
      });
  }

  update(game: Game, dt: number): void {
    const q = quilt(game);
    const t = game.state.uiTime;
    if (q.cells.filter((n, c) => n && n === c).length >= 5 && game.quests.festival !== 'done') this.call();
    if (q.guests) this.call();
    LAMPS.forEach((l, i) => {
      const lamp = this.lit[i];
      const goal = game.quests[lampKey(l.id)] === 'done' ? 1 : 0;
      lamp.on = lamp.on < 0 ? goal : lamp.on + Math.sign(goal - lamp.on) * Math.min(Math.abs(goal - lamp.on), dt * 1.6);
      const flicker = this.calm.matches ? 1 : 1 + 0.07 * Math.sin(t * 6.3 + i * 2.1);
      lamp.glass.emissiveIntensity = 1.15 * lamp.on * flicker;
      lamp.glass.color.set('#6b5648').lerp(WARM, lamp.on);
      lamp.halo.opacity = 0.75 * lamp.on * flicker;
    });
    const beat = beatNow(game);
    // The chair is set down with the tailor's words, and stays for good.
    const last = q.feast >= 0 && !(beat?.last || beat?.text.includes('這張留著'));
    this.chair.visible = game.quests.festival === 'done' && !last;
    const here = guestsHere(game);
    for (const [id, g] of this.guests) {
      const lamp = LAMPS.find((l) => l.guest === id);
      const invited = here && (!lamp || game.quests[lampKey(lamp.id)] === 'done');
      if (!invited) g.come = 0;
      else g.come = this.calm.matches || q.feast < 0 ? 1 : Math.min(1, g.come + dt / 1.1);
      g.root.visible = invited;
      if (!invited) continue;
      const u = g.come * g.come * (3 - 2 * g.come);
      const speaking = beat?.guest === id;
      const wave = speaking && g.come > 0.6;
      const swing = this.calm.matches ? 0 : Math.sin(t * 7) * 0.3;
      if (g.spot.from === 0) {
        g.root.position.set(g.spot.x, HANG.up + (HANG.y - HANG.up) * u, GUEST_Z - 0.06);
        g.root.rotation.z = this.calm.matches ? 0 : 0.04 * Math.sin(t * 1.7);
      } else {
        const walking = g.come < 1;
        const x = g.spot.x + g.spot.from * 0.75 * (1 - u);
        g.root.position.set(x, YARD_Y + (walking ? Math.abs(Math.sin(t * 10)) * 0.03 : 0), GUEST_Z);
        g.root.scale.setScalar(Math.min(1, 0.3 + g.come * 2.5));
        // Coming in they look ahead; then towards whoever stands in the middle.
        g.root.rotation.y = walking ? -g.spot.from * 1.1 : -g.spot.from * 0.35;
        g.play?.(walking ? 'walk' : wave ? 'wave' : 'idle');
      }
      if (g.mixer) g.mixer.update(dt);
      else if (g.arm) g.arm.rotation.z = wave ? 1.9 + swing : 0.06;
    }
  }
}
const WARM = new THREE.Color('#ffd58a');

function glow(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.9)');
  g.addColorStop(0.35, 'rgba(255,255,255,.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
