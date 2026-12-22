import * as THREE from 'three';
import type { LevelData } from '../level/types';

/**
 * Cloth weave and evening light (H01 §18.47), a trial on level 4 only. Everything here is laid over
 * the loaded models at run time: no GLB, texture or material file is changed, and a level without an
 * entry in LOOKS keeps the shared lights and its own surfaces.
 *
 *  - weave: raised threads (normal and a little tone) on every cloth surface, sized in world units, so
 *    a wide platform and a small flag carry the same thread. Wood and metal are left alone.
 *  - haze: what stands behind the play plane (the hills, the far cloth) takes on the evening sky.
 *  - glow: soft halos and three small lights at lamps that are already in the scene.
 *
 * ?look=off shows the level without any of it.
 */
export interface Look {
  background: string;
  exposure: number;
  sky: [string, string, number];
  key: { color: string; power: number; at: [number, number, number] };
  rim: [string, number];
  fill: [string, number];
  /**
   * Evening sky over what stands behind z `from`, full at `to`: four colours at four heights (world y).
   * The lowest is the shade the play plane stands out against.
   */
  haze: { from: number; to: number; amount: number; heights: [number, number, number, number]; colors: [string, string, string, string] };
  /** World size of eight threads, and how deep they read. */
  weave: { tile: number; depth: number };
  /** Lamps: `lit: 'lamp'` follows the level's lamp toggle. */
  glows: { at: [number, number, number]; size: number; color: string; opacity: number; light?: [number, number]; lit?: 'lamp' }[];
}

const LAMP = '#ffb65c';

export const LOOKS: Partial<Record<LevelData['id'], Look>> = {
  'patchwork-plaza': {
    background: '#2a1f45',
    exposure: 1.22,
    sky: ['#c3b4e6', '#b08562', 1.4],
    key: { color: '#ffc58c', power: 2.75, at: [-8, 6.2, 7] },
    rim: ['#8f86ff', 0.8],
    fill: ['#ffd0a8', 0.7],
    haze: { from: -2.18, to: -2.6, amount: 0.88, heights: [1.6, 3.7, 4.7, 5.9], colors: ['#2b2452', '#c9775a', '#7f4a72', '#3d316b'] },
    weave: { tile: 0.36, depth: 0.55 },
    glows: [
      { at: [4.0, 4.0, -0.1], size: 1.5, color: LAMP, opacity: 0.55, light: [3.2, 3.4], lit: 'lamp' },
      { at: [2.55, 4.2, -0.35], size: 1.1, color: LAMP, opacity: 0.45 },
      { at: [-5.1, 1.42, -1.2], size: 0.95, color: LAMP, opacity: 0.4 },
      { at: [-3.0, 1.42, -1.2], size: 0.95, color: LAMP, opacity: 0.4, light: [2.6, 3.6] },
      { at: [-0.9, 1.42, -1.2], size: 0.95, color: LAMP, opacity: 0.4 },
    ],
  },
};

export const lookFor = (id: string, search: string): Look | undefined =>
  new URLSearchParams(search).get('look') === 'off' ? undefined : LOOKS[id as LevelData['id']];

/**
 * Cloth or wood? The shared model textures are grey patterns without names. Wood grain runs along
 * one direction (hardly any change along it); a weave changes as much both ways.
 */
export function isGrain(px: ArrayLike<number>, w: number, h: number): boolean {
  let across = 0;
  let down = 0;
  const at = (x: number, y: number) => px[(y * w + x) * 4 + 1];
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      across += Math.abs(at(x + 1, y) - at(x, y));
      down += Math.abs(at(x, y + 1) - at(x, y));
    }
  return Math.min(across, down) < 0.6 * Math.max(across, down);
}

const grains = new WeakMap<object, boolean>();
function grainy(map: THREE.Texture): boolean {
  const img = map.image as CanvasImageSource & { width: number; height: number };
  const known = grains.get(img);
  if (known !== undefined) return known;
  let grain = true;
  try {
    const c = document.createElement('canvas');
    c.width = Math.min(128, img.width);
    c.height = Math.min(128, img.height);
    const g = c.getContext('2d', { willReadFrequently: true })!;
    // A corner at full size: scaling down would blur the threads away.
    g.drawImage(img, 0, 0);
    grain = isGrain(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  } catch {
    /* unreadable: leave the surface as it is */
  }
  grains.set(img, grain);
  return grain;
}

/** Slopes in red and green, height in blue, from a height function that repeats every `size`. */
function reliefTexture(size: number, height: (x: number, y: number) => number, slope: number): THREE.DataTexture {
  const hs = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) hs[y * size + x] = height(x / size, y / size);
  const at = (x: number, y: number) => hs[((y + size) % size) * size + ((x + size) % size)];
  const px = new Uint8Array(size * size * 4);
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const n = (y * size + x) * 4;
      px[n] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * slope);
      px[n + 1] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * slope);
      px[n + 2] = byte(at(x, y));
      px[n + 3] = 255;
    }
  const t = new THREE.DataTexture(px, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** Plain weave, eight threads each way: round threads that dive under their neighbours. */
export function weaveHeight(u: number, v: number): number {
  const x = u * 8;
  const y = v * 8;
  const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
  const a = (over ? x : y) % 1;
  const b = (over ? y : x) % 1;
  const round = Math.sin(Math.PI * a);
  const twist = 0.06 * Math.sin(2 * Math.PI * (a * 1 + b * 3));
  return Math.max(0, Math.sqrt(round) * (0.45 + 0.5 * Math.sin(Math.PI * b)) + twist * round);
}

/** Slow puckers in the cloth, so a wide face is never one flat tone. */
const pucker = (u: number, v: number) => {
  const s = (a: number, b: number, p: number) => Math.sin(2 * Math.PI * (a * u + b * v) + p);
  return 0.5 + 0.12 * (s(1, 2, 0.4) + s(3, -1, 1.9) + s(-2, 4, 4.2) + 0.7 * s(5, 3, 2.7));
};

const WEAVE_VERTEX = /* glsl */ `
  vec3 weaveScale = vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) );
  vWeaveP = position * weaveScale;
  vWeaveN = normal / max( weaveScale, vec3( 1e-5 ) );`;

const WEAVE_FRAGMENT = /* glsl */ `
  {
    vec3 wn = normalize( vWeaveN );
    // The face it lies on picks the plane, so each surface reads the threads once.
    vec3 wa = abs( wn );
    int side = wa.z >= max( wa.x, wa.y ) ? 2 : ( wa.y >= wa.x ? 1 : 0 );
    vec2 uv = side == 2 ? vWeaveP.xy : ( side == 1 ? vWeaveP.xz : vWeaveP.zy );
    vec3 t = texture2D( weaveMap, uv / weaveTile ).xyz;
    float q = texture2D( puckerMap, uv / 2.6 ).z;
    // Tops are seen almost edge-on: full threads there would bunch up into beads.
    float deep = weaveDepth * mix( 0.5, 1.0, smoothstep( 0.2, 0.7, abs( normal.z ) ) );
    vec2 st = t.xy - 0.5;
    vec3 slope = side == 2 ? vec3( st, 0.0 ) : ( side == 1 ? vec3( st.x, 0.0, st.y ) : vec3( 0.0, st.y, st.x ) );
    mat3 axes = mat3( normalize( modelViewMatrix[0].xyz ), normalize( modelViewMatrix[1].xyz ), normalize( modelViewMatrix[2].xyz ) );
    normal = normalize( normal - axes * slope * 2.0 * deep );
    diffuseColor.rgb *= ( 1.0 + deep * ( t.z - 0.55 ) * 0.9 ) * ( 0.84 + 0.32 * q );
    // Loose fibres catch the light along the turning edge.
    totalEmissiveRadiance += diffuseColor.rgb * 0.3 * pow( 1.0 - abs( normal.z ), 3.0 );
  }`;

type Patch = 'weave' | 'haze';

export class LookView {
  readonly root = new THREE.Group();
  private readonly seen = new WeakSet<THREE.Material>();
  private readonly woven: THREE.Material[] = [];
  private readonly lamps: { sprite: THREE.Sprite; light?: THREE.PointLight; opacity: number; power: number; lit: boolean }[] = [];
  private readonly uniforms: Record<string, { value: unknown }>;
  private detail = true;
  private frame = 0;

  constructor(private readonly look: Look) {
    this.uniforms = {
      weaveMap: { value: reliefTexture(256, weaveHeight, 2.2) },
      puckerMap: { value: reliefTexture(64, pucker, 1) },
      weaveTile: { value: look.weave.tile },
      weaveDepth: { value: look.weave.depth },
      hazeDepth: { value: new THREE.Vector3(look.haze.from, look.haze.to, look.haze.amount) },
      hazeHeights: { value: new THREE.Vector4(...look.haze.heights) },
      hazeColors: { value: look.haze.colors.map((c) => new THREE.Color(c)) },
    };
    const halo = haloTexture();
    for (const g of look.glows) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: halo, color: g.color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: g.opacity }),
      );
      sprite.position.set(...g.at);
      sprite.scale.setScalar(g.size);
      this.root.add(sprite);
      let light: THREE.PointLight | undefined;
      if (g.light) {
        light = new THREE.PointLight(g.color, g.light[0], g.light[1], 1.6);
        light.position.set(g.at[0], g.at[1], g.at[2] + 0.45);
        this.root.add(light);
      }
      this.lamps.push({ sprite, light, opacity: g.opacity, power: g.light?.[0] ?? 0, lit: g.lit === 'lamp' });
    }
  }

  /** Dress what is in the scene. Models that load late are picked up by a look now and then. */
  update(scene: THREE.Scene, lampOn: boolean, time: number): void {
    if (this.frame++ % 20 === 0) this.dress(scene);
    this.lamps.forEach((l, i) => {
      const on = l.lit && !lampOn ? 0 : 1 + 0.06 * Math.sin(time * 2.3 + i * 1.7);
      l.sprite.material.opacity = l.opacity * on;
      if (l.light) l.light.intensity = l.power * on;
    });
  }

  /** Threads off when the machine can't keep up (render/quality.ts); the evening colours stay. */
  setDetail(on: boolean): void {
    if (this.detail === on) return;
    this.detail = on;
    for (const m of this.woven) m.needsUpdate = true;
  }

  private dress(scene: THREE.Scene): void {
    const box = new THREE.Box3();
    const size = new THREE.Vector3();
    const wide = new Map<THREE.MeshStandardMaterial, { size: number; front: number }>();
    const visit = (o: THREE.Object3D) => {
      if (o.userData.ownFinish) return;
      o.children.forEach(visit);
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(m instanceof THREE.MeshStandardMaterial) || this.seen.has(m)) continue;
        box.setFromObject(mesh);
        if (box.isEmpty()) continue;
        box.getSize(size);
        const w = wide.get(m) ?? { size: 0, front: -Infinity };
        w.size = Math.max(w.size, size.x, size.y);
        w.front = Math.max(w.front, box.max.z);
        wide.set(m, w);
      }
    };
    visit(scene);
    for (const [m, w] of wide) {
      this.seen.add(m);
      const patches: Patch[] = [];
      // Small things and figures keep their own finer pattern: these threads would swallow them.
      if (m.map && m.roughness > 0.6 && m.metalness < 0.2 && !m.normalMap && w.size > 0.75 && !grainy(m.map)) patches.push('weave');
      if (w.front < this.look.haze.from) patches.push('haze');
      if (patches.length) this.patch(m, patches);
    }
  }

  private patch(m: THREE.MeshStandardMaterial, patches: Patch[]): void {
    const weave = patches.includes('weave');
    const haze = patches.includes('haze');
    if (weave) this.woven.push(m);
    m.onBeforeCompile = (s) => {
      const on = weave && this.detail;
      Object.assign(s.uniforms, this.uniforms);
      let v = '';
      let f = '';
      if (on) {
        v += 'varying vec3 vWeaveP;\nvarying vec3 vWeaveN;\n';
        f += 'varying vec3 vWeaveP;\nvarying vec3 vWeaveN;\nuniform sampler2D weaveMap;\nuniform sampler2D puckerMap;\nuniform float weaveTile;\nuniform float weaveDepth;\nuniform mat4 modelViewMatrix;\n';
        s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${WEAVE_VERTEX}`);
        s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${WEAVE_FRAGMENT}`);
      }
      if (haze) {
        v += 'varying vec3 vHazeP;\n';
        f += 'varying vec3 vHazeP;\nuniform vec3 hazeDepth;\nuniform vec4 hazeHeights;\nuniform vec3 hazeColors[4];\n';
        s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHazeP = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          /* glsl */ `
  {
    float back = clamp( ( vHazeP.z - hazeDepth.x ) / ( hazeDepth.y - hazeDepth.x ), 0.0, 1.0 );
    vec3 dusk = mix( hazeColors[0], hazeColors[1], smoothstep( hazeHeights.x, hazeHeights.y, vHazeP.y ) );
    dusk = mix( dusk, hazeColors[2], smoothstep( hazeHeights.y, hazeHeights.z, vHazeP.y ) );
    dusk = mix( dusk, hazeColors[3], smoothstep( hazeHeights.z, hazeHeights.w, vHazeP.y ) );
    // Nearer hills stay in shade; only the farther ones and the sky glow.
    dusk = mix( hazeColors[0], dusk, 0.35 + 0.65 * back );
    float far = hazeDepth.z * smoothstep( 0.0, 0.35, back );
    // Keep the cloth's own light and dark in what the sky covers.
    float tone = clamp( 0.72 + 3.0 * dot( outgoingLight, vec3( 0.3, 0.6, 0.1 ) ), 0.72, 1.15 );
    outgoingLight = mix( outgoingLight, dusk * tone, far );
  }
  #include <opaque_fragment>`,
        );
      }
      s.vertexShader = v + s.vertexShader;
      s.fragmentShader = f + s.fragmentShader;
    };
    m.customProgramCacheKey = () => `look:${weave && this.detail ? 'w' : ''}${haze ? 'h' : ''}`;
    m.needsUpdate = true;
  }
}

function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.18, 'rgba(255,255,255,0.45)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
