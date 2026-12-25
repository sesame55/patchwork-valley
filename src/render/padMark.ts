import * as THREE from 'three';
import { heightAtX } from '../game/cloth';
import type { Game } from '../game/game';
import { dropPad } from '../game/reel';

/**
 * 落點記號 (H01 §18.69), level 8: where on the cloth to let go of it, to land on the pad below. A pair
 * of footprints in a dashed ring at the cloth's edge and a dashed line down to the pad. Drawn by code;
 * built the first time it is needed.
 */
const CREAM = '#fff3d2';
const GOLD = '#ffd76a';
const DASH = 0.11;

function footprints(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(20, 38, 44, 0.86)';
  x.beginPath();
  x.arc(64, 64, 58, 0, Math.PI * 2);
  x.fill();
  // White: the material's colour tints it.
  x.strokeStyle = x.fillStyle = '#ffffff';
  x.lineWidth = 7;
  x.setLineDash([15, 10.5]);
  x.stroke();
  for (const [cx, cy] of [[45, 70], [83, 58]]) {
    x.beginPath();
    x.ellipse(cx, cy - 9, 12, 16, 0, 0, Math.PI * 2);
    x.ellipse(cx, cy + 19, 8.5, 8, 0, 0, Math.PI * 2);
    x.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export class PadMark {
  private root?: THREE.Group;
  private readonly dashes: THREE.Mesh[] = [];
  private readonly ink = new THREE.MeshBasicMaterial({ color: CREAM, transparent: true, depthWrite: false });
  private feet!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

  constructor(private readonly scene: THREE.Scene) {}

  private build(): THREE.Group {
    const root = new THREE.Group();
    this.feet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, 0.5),
      new THREE.MeshBasicMaterial({ map: footprints(), color: CREAM, transparent: true, depthWrite: false }),
    );
    root.add(this.feet);
    const geo = new THREE.PlaneGeometry(0.035, DASH * 0.6);
    for (let i = 0; i < 20; i++) {
      const d = new THREE.Mesh(geo, this.ink);
      this.dashes.push(d);
      root.add(d);
    }
    this.scene.add(root);
    return root;
  }

  update(game: Game): void {
    const drop = dropPad(game);
    const y = drop && heightAtX(game.shape, drop.x);
    if (!drop || y === null || y === undefined) {
      if (this.root) this.root.visible = false;
      return;
    }
    const root = (this.root ??= this.build());
    root.visible = true;
    // In front of the cloth's near edge, just under its top face.
    root.position.set(drop.x, 0, 0.62);
    const color = drop.over ? GOLD : CREAM;
    this.feet.material.color.set(color);
    this.ink.color.set(color);
    this.feet.position.y = y - 0.3;
    this.feet.scale.setScalar(drop.over ? 1.12 : 1);
    const top = y - 0.6;
    this.dashes.forEach((d, i) => {
      d.position.y = top - i * DASH;
      d.visible = d.position.y > drop.y + 0.06;
    });
  }
}
