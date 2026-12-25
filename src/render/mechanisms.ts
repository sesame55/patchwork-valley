import * as THREE from 'three';
import { heightAtX, lerp } from '../game/cloth';
import type { Game } from '../game/game';
import { toggleReady } from '../game/reel';
import type { LevelData } from '../level/types';
import type { BackLayerView } from './backLayer';
import { smooth } from './ease';
import type { SceneryHandles } from './placeholders';

/** What the bridge levels work with: cover, doors, rack, F spots (toggles) and level 4's delivery cart. */
export class MechanismsView {
  private readonly lowRim?: THREE.MeshStandardMaterial;
  /** Level 6: the basket was sent down in this visit; on a revisit it has moved on to 07. */
  private sendSeen = false;
  private sendT = 0;

  constructor(
    private readonly level: LevelData,
    private readonly scenery: SceneryHandles,
    propsRoot?: THREE.Object3D,
    private readonly back?: BackLayerView,
  ) {
    const rim = propsRoot?.getObjectByName('eyelet_lower')?.children[0];
    if (rim instanceof THREE.Mesh && rim.material instanceof THREE.MeshStandardMaterial) {
      const glow = rim.material.clone();
      glow.emissive.setHex(0x238576);
      rim.material = this.lowRim = glow;
    }
  }

  update(game: Game, dt: number): void {
    this.animateCover(game, dt);
    this.animateToggles(game, dt);
    this.animateDelivery(game);
    this.animateRack(game, dt);
    this.lightEyelet(game);
  }

  private animateCover(game: Game, dt: number): void {
    const s = game.state;
    const L = this.level;
    const sc = this.scenery;
    const k = (rate: number) => Math.min(1, dt * rate);
    if (L.cover) {
      // Flip up and slide back: open, the cloth stands behind the actor, not through them.
      sc.flapPivot.rotation.x = L.cover.openAngle * s.flap;
      sc.flapPivot.position.z = lerp(L.cover.z, L.cover.openZ ?? -0.3, smooth(0, 0.6, s.flap));
    }
    for (const c of sc.coverCords) c.visible = !s.flipped;
    if (sc.latchRing) {
      sc.latchRing.position.y = lerp(sc.latchRing.position.y, s.unlocked ? 0.75 : 0.42, k(5));
      sc.latchRing.rotation.z = s.unlocked ? 0.6 : Math.sin(s.time * 2) * 0.08;
    }
    // Level 2 drives the door from its opening progress; level 1 opens it when unlocked.
    const open = L.doorBar ? s.door : s.unlocked ? 1 : 0;
    const door = sc.doorPanel;
    if (door && sc.doorRoll) {
      door.scale.y = L.doorBar ? Math.max(0.06, 1 - open) : lerp(door.scale.y, open ? 0.06 : 1, k(3));
      sc.doorRoll.visible = door.scale.y < 0.95;
    }
  }

  /** The rack on its rope and pulley, the check that holds it, the door bar, the hidden sample patch. */
  private animateRack(game: Game, dt: number): void {
    const s = game.state;
    const L = this.level;
    const sc = this.scenery;
    const k = (rate: number) => Math.min(1, dt * rate);
    const R = L.rack;
    if (R && sc.rack && sc.pulley && sc.rackRope) {
      const y = R.restY + R.lift * s.rack;
      sc.rack.position.y = y;
      sc.pulley.rotation.z = -s.rack * 4;
      const e = L.eyelets.upper;
      const P = R.pulley;
      const rx = (R.minX + R.maxX) / 2;
      const pts = sc.rackRope.geometry.attributes.position as THREE.BufferAttribute;
      pts.setXYZ(0, e.x + 0.06, e.y + 0.12, 0);
      // Rope wraps the pulley from the eyelet's side to the rack's side.
      const side = e.x >= P.x ? 0.22 : -0.22;
      pts.setXYZ(1, P.x + side, P.y, P.z + 0.05);
      pts.setXYZ(2, P.x - side, P.y, P.z + 0.05);
      pts.setXYZ(3, rx, y + 0.9, R.z);
      pts.needsUpdate = true;
    }
    if (sc.checkPawl) sc.checkPawl.rotation.z = lerp(sc.checkPawl.rotation.z, s.latched ? -0.15 : 0.7, k(12));
    if (sc.doorBar) {
      sc.doorBar.userData.baseX ??= sc.doorBar.position.x;
      sc.doorBar.position.x = lerp(sc.doorBar.position.x, sc.doorBar.userData.baseX - (s.doorOpening ? 0.6 : 0), k(6));
    }
    if (sc.sample) sc.sample.visible = !s.sample;
  }

  /** The low eyelet glows once it can be reached. */
  private lightEyelet(game: Game): void {
    const s = game.state;
    const eye = this.scenery.lowerEyelet as THREE.Mesh;
    (eye.material as THREE.MeshStandardMaterial).emissiveIntensity = game.lowerOpen
      ? 1 + Math.sin(s.time * 4) * 0.6
      : 0.3;
    if (this.lowRim) this.lowRim.emissiveIntensity = game.lowerOpen ? 0.65 + 0.25 * Math.sin(s.time * 4) : 0;
  }

  /** Level 4: the cart rolls along the rear lane once; then the basket rises to the dock. */
  private animateDelivery(game: Game): void {
    const D = this.level.delivery;
    const { cart, basket } = this.scenery;
    if (!D || !cart || !basket) return;
    const s = game.state;
    const T = D.track;
    // Ease in and out so the run reads as a wind-up toy setting off and stopping.
    const e = s.cart * s.cart * (3 - 2 * s.cart);
    const x = lerp(T.fromX, T.toX, e);
    // Before setting off: a small idle rock once the station lamp is lit (it is waiting).
    const lamp = this.level.toggles?.find((t) => t.visual === 'lamp');
    const waiting = !s.cartStarted && !!lamp && s.toggles[lamp.id];
    cart.position.x = x;
    cart.rotation.z = waiting ? Math.sin(s.time * 6) * 0.03 : 0;
    basket.position.x = x;
    basket.position.y = lerp(D.basket.fromY, D.basket.toY, s.basket * s.basket * (3 - 2 * s.basket));
    basket.visible = !s.won;
  }

  /** Level 3 on: sheet rolls up, guardrail and pad fold down, template is taken, the seat's cloth pulls flat. */
  private animateToggles(game: Game, dt: number): void {
    const s = game.state;
    for (const t of this.level.toggles ?? []) {
      const parts = this.scenery.toggles[t.id];
      if (!parts) continue;
      const a = s.toggleAnim[t.id] ?? 0;
      const { main, extra } = parts;
      switch (t.visual) {
        case 'sheet':
          main.scale.y = Math.max(0.05, 1 - a);
          main.visible = main.scale.y > 0.06;
          if (extra) extra.visible = a > 0.3;
          break;
        case 'pad':
          // Swing to the right until flat on the floor.
          main.rotation.z = (-Math.PI / 2) * a;
          break;
        case 'ladder':
          main.scale.y = lerp(0.13, 1, a);
          break;
        case 'door':
          // Swings into the alley; the bar behind it turns up first.
          main.rotation.y = 1.75 * a;
          if (extra) extra.rotation.z = -1.35 * a;
          break;
        case 'pickup':
          main.visible = !s.toggles[t.id];
          main.position.y = t.spot.y + 0.12 + Math.sin(s.time * 3) * 0.03;
          main.rotation.y = s.time * 1.2;
          break;
        case 'board':
          main.rotation.x = lerp(-0.08, Math.PI / 2, a);
          if (extra) extra.visible = !s.toggles[t.id];
          break;
        case 'lamp': {
          const m = (extra as THREE.Mesh).material as THREE.MeshStandardMaterial;
          m.emissiveIntensity = s.toggles[t.id] ? 1.2 + Math.sin(s.time * 3) * 0.2 : 0.05;
          break;
        }
        case 'ticket':
          main.rotation.y = Math.PI * a;
          break;
        case 'pocket':
          // Rides on the cloth's free end; only there to see while the cloth hangs down.
          main.visible = s.anchor === 'hang' && game.settled && !s.toggles[t.id];
          main.position.set(s.end.x, s.end.y, 0);
          if (extra) extra.rotation.y = s.time * 3;
          break;
        case 'curio': {
          // 探索 find: gone once taken; the glint shows only while it can be taken.
          const ready = (!t.needs || !!s.toggles[t.needs]) && toggleReady(game, t);
          main.visible = !s.toggles[t.id] && (ready || !t.look?.appears);
          if (t.layer && this.back?.hidden) main.visible &&= this.back.depth(game) > 0;
          if (extra) {
            extra.visible = ready;
            extra.rotation.y = s.time * 3;
            extra.position.y = (t.look?.glintY ?? 0.28) + Math.sin(s.time * 3) * 0.03;
          }
          break;
        }
        case 'lever':
          main.rotation.z = 0.35 - 0.7 * a;
          break;
        case 'sendBasket': {
          // Slides down the cloth, then hops off its front edge onto the vat floor, clear of the ramp.
          const down = s.toggles[t.id];
          this.sendSeen ||= !down;
          this.sendT = down ? this.sendT + dt : 0;
          const x = lerp(t.spot.x, 1, smooth(0, 1.1, this.sendT));
          const hop = smooth(1.1, 1.55, this.sendT);
          const on = heightAtX(game.shape, x) ?? t.spot.y;
          main.position.set(x, lerp(on, this.level.eyelets.lower.y - 0.08, hop) + 0.12 * Math.sin(Math.PI * hop), lerp(-0.15, 0.62, hop));
          main.visible = this.sendSeen;
          break;
        }
        case 'rubbing': {
          // Out while the raft waits mid-river (or once rubbed), back in otherwise. Level 8: out once
          // enough body-line stages are done (the joined window).
          const out =
            s.toggles[t.id] ||
            (t.needsStage !== undefined
              ? s.stage >= t.needsStage
              : s.reel.teeth === t.readyAtTooth && Math.abs(s.reel.anim - s.reel.teeth) < 1e-3);
          main.scale.y = lerp(main.scale.y, out ? 1 : 0.05, 0.15);
          if (extra) extra.visible = !!s.toggles[t.id];
          break;
        }
        case 'seat': {
          // Drooping over the neighbour's window → pulled flat and slid along the line.
          const art = t.art!;
          const cx = (art.minX + art.maxX) / 2;
          main.position.x = cx + a * 1.0;
          main.rotation.z = 0.22 * (1 - a);
          main.scale.y = 1 - 0.25 * a;
          if (extra) extra.visible = !!s.toggles[t.id];
          break;
        }
      }
    }
  }
}
