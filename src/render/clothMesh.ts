import * as THREE from 'three';
import { type ClothShape, pointAt, tangentAt } from '../game/cloth';
import { PALETTE, clothMaterial } from './fabric';

const SEG_U = 56;
const SEG_V = 6;

/**
 * The sheet mesh. Its top face is built from the exact same curve (game/cloth.ts)
 * the collision uses, every frame; nothing here decides where the player can stand.
 */
export class ClothMesh {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  private readonly pos: Float32Array;
  private readonly geo: THREE.BufferGeometry;
  /** Running stitch along the top front edge, makes tension readable. */
  readonly seam: THREE.Line;
  private readonly seamPos: Float32Array;

  private binding?: THREE.InstancedMesh;
  private readonly stitch = new THREE.Object3D();

  constructor(
    private readonly width: number,
    private readonly thickness: number,
    tailored = false,
  ) {
    const cols = SEG_U + 1;
    const rows = SEG_V + 1;
    const top = cols * rows;
    const vertCount = top * 2 + cols * 4; // top, bottom, front edge (2 rows), back edge (2 rows)
    this.pos = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const idx: number[] = [];

    const grid = (offset: number, flip: boolean) => {
      for (let j = 0; j < SEG_V; j++)
        for (let i = 0; i < SEG_U; i++) {
          const a = offset + j * cols + i;
          const b = a + 1;
          const c = a + cols;
          const d = c + 1;
          if (flip) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
    };
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const n = k * top + j * cols + i;
          uv[n * 2] = (i / SEG_U) * 6;
          uv[n * 2 + 1] = j / SEG_V;
        }
    grid(0, false);
    grid(top, true);
    // Edge strips: 2 rows each (top line, bottom line).
    const edge = (offset: number, flip: boolean) => {
      for (let i = 0; i < cols; i++) {
        uv[(offset + i) * 2] = (i / SEG_U) * 6;
        uv[(offset + i) * 2 + 1] = 0;
        uv[(offset + cols + i) * 2] = (i / SEG_U) * 6;
        uv[(offset + cols + i) * 2 + 1] = 0.08;
      }
      for (let i = 0; i < SEG_U; i++) {
        const a = offset + i;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        if (flip) idx.push(a, c, b, b, c, d);
        else idx.push(a, b, c, b, d, c);
      }
    };
    edge(top * 2, false);
    edge(top * 2 + cols * 2, true);

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.material = clothMaterial(
      { base: PALETTE.sheet, accent: '#7d6a4a', cell: 6, border: '#7a4b2c', repeat: [1, 1] },
      { side: THREE.DoubleSide },
    );
    this.mesh = new THREE.Mesh(this.geo, this.material);
    if (tailored) {
      // A pair of piped edges, with a contrasting overcast stitch at each sample.
      const binding = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(1, 1, 1, 7),
        new THREE.MeshStandardMaterial({ roughness: 0.88 }),
        SEG_U * 3,
      );
      binding.frustumCulled = false;
      binding.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const edge = new THREE.Color('#367a73');
      const back = new THREE.Color('#b87135');
      const thread = new THREE.Color('#ffdb8f');
      for (let i = 0; i < SEG_U; i++) {
        binding.setColorAt(i, edge);
        binding.setColorAt(i + SEG_U, back);
        binding.setColorAt(i + SEG_U * 2, thread);
      }
      this.mesh.add(binding);
      this.binding = binding;
    }
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;

    this.seamPos = new Float32Array(cols * 3);
    const seamGeo = new THREE.BufferGeometry();
    seamGeo.setAttribute('position', new THREE.BufferAttribute(this.seamPos, 3));
    this.seam = new THREE.Line(
      seamGeo,
      new THREE.LineDashedMaterial({ color: '#6b3a22', dashSize: 0.08, gapSize: 0.06 }),
    );
    this.seam.frustumCulled = false;
  }

  update(shape: ClothShape, passable: boolean): void {
    const cols = SEG_U + 1;
    const rows = SEG_V + 1;
    const top = cols * rows;
    const w = this.width;
    const th = this.thickness;
    const set = (n: number, x: number, y: number, z: number) => {
      this.pos[n * 3] = x;
      this.pos[n * 3 + 1] = y;
      this.pos[n * 3 + 2] = z;
    };
    for (let i = 0; i < cols; i++) {
      const u = i / SEG_U;
      const p = pointAt(shape, u);
      const t = tangentAt(shape, u);
      // Normal pointing "up" from the curve; thickness hangs below the walkable top face.
      const nx = -t.y;
      const ny = t.x;
      const sgn = ny >= 0 ? 1 : -1;
      const bx = p.x - nx * sgn * th;
      const by = p.y - ny * sgn * th;
      for (let j = 0; j < rows; j++) {
        const z = -w / 2 + (j / SEG_V) * w;
        set(j * cols + i, p.x, p.y, z);
        set(top + j * cols + i, bx, by, z);
      }
      const front = top * 2;
      set(front + i, p.x, p.y, w / 2);
      set(front + cols + i, bx, by, w / 2);
      const back = top * 2 + cols * 2;
      set(back + i, p.x, p.y, -w / 2);
      set(back + cols + i, bx, by, -w / 2);
      this.seamPos[i * 3] = p.x;
      this.seamPos[i * 3 + 1] = p.y + 0.004;
      this.seamPos[i * 3 + 2] = w / 2 - 0.06;
    }
    if (this.binding) {
      const o = this.stitch;
      const front = 2 * top;
      for (let i = 0; i < SEG_U; i++) {
        const a = (front + i) * 3;
        const dx = this.pos[a + 3] - this.pos[a];
        const dy = this.pos[a + 4] - this.pos[a + 1];
        const length = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const x = this.pos[a] + dx / 2;
        const y = this.pos[a + 1] + dy / 2;
        const bx = this.pos[a + cols * 3] - this.pos[a];
        const by = this.pos[a + cols * 3 + 1] - this.pos[a + 1];
        o.rotation.z = angle - Math.PI / 2;
        o.scale.set(0.016, length + 0.005, 0.016);
        o.position.set(x + bx * 0.35, y + by * 0.35, w / 2);
        o.updateMatrix();
        this.binding.setMatrixAt(i, o.matrix);
        o.position.set(x, y, -w / 2);
        o.updateMatrix();
        this.binding.setMatrixAt(i + SEG_U, o.matrix);
        o.position.set(x + bx * 0.45, y + by * 0.45, w / 2 + 0.016);
        o.rotation.z = angle - 0.36;
        o.scale.set(0.0065, th * 1.21, 0.0065);
        o.updateMatrix();
        this.binding.setMatrixAt(i + 2 * SEG_U, o.matrix);
      }
      this.binding.instanceMatrix.needsUpdate = true;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
    (this.seam.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.seam.computeLineDistances();
    // Cloth that can't be crossed (hanging, moving or slack) reads dimmer and cooler.
    this.material.color.set(passable ? '#ffffff' : '#a9adc4');
  }

  /** Swap in Codex's cloth texture when the manifest provides one. */
  setTexture(tex: THREE.Texture): void {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.material.map = tex;
    this.material.needsUpdate = true;
  }
}
