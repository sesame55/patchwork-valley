import * as THREE from 'three';
import type { LevelData } from '../level/types';

/**
 * Cloth weave and the time of day (H01 §18.47, §18.48). The eight stations are one walk: morning at
 * 01, dusk at 04, night over the lining, first light at 08. Everything here is laid over the loaded
 * models at run time: no GLB, texture or material file is changed.
 *
 *  - weave: raised threads (normal and a little tone) on every cloth surface, sized in world units, so
 *    a wide platform and a small flag carry the same thread. Wood and metal are left alone.
 *  - haze: what stands behind the play plane (the hills, the far cloth) takes on the sky of the hour.
 *  - glow: soft halos and three small lights at lamps that are already in the scene.
 *
 * ?look=off shows the level without any of it.
 */
export interface Haze {
  /**
   * World z where the sky starts to show and where it is full; four colours at four heights (world y),
   * the lowest being the shade the play plane stands out against. `soft`: how far back (0…1) it takes
   * to reach the full amount; larger keeps the nearer houses in their own colours.
   */
  from: number;
  to: number;
  amount: number;
  soft?: number;
  heights: [number, number, number, number];
  colors: [string, string, string, string];
}

export interface Look {
  background: string;
  exposure: number;
  sky: [string, string, number];
  key: { color: string; power: number; at: [number, number, number] };
  rim: [string, number];
  fill: [string, number];
  /** The sky over what stands behind the play plane. */
  haze: Haze;
  /** Level 8's ending turns the quilt over: the sky on the front side. */
  front?: Haze;
  /** World size of eight threads, and how deep they read. */
  weave: { tile: number; depth: number };
  /** Lamps: `lit: 'lamp'` follows the level's lamp toggle; `fire` flickers. */
  glows: { at: [number, number, number]; size: number; color: string; opacity: number; light?: [number, number]; lit?: 'lamp'; fire?: true }[];
  /** Lamplight lying on water: broken streaks, `size` wide and high. */
  streaks?: { at: [number, number, number]; size: [number, number]; opacity: number }[];
}

const LAMP = '#ffb65c';
const WEAVE = { tile: 0.36, depth: 0.55 };
const lamp = (x: number, y: number, z: number, size = 1, light?: [number, number]) => ({ at: [x, y, z] as [number, number, number], size, color: '#ff9c3e', opacity: 0.6, light });

export const LOOKS: Partial<Record<LevelData['id'], Look>> = {
  // Morning: pale gold over the hills, mist in the valley.
  'old-sheet-valley': {
    background: '#6f8fae',
    exposure: 1.2,
    sky: ['#dce8ff', '#c4a988', 1.6],
    key: { color: '#ffe3b4', power: 2.6, at: [-7, 7.5, 7] },
    rim: ['#a9c8ff', 0.6],
    fill: ['#fff0dc', 0.8],
    haze: { from: -1.82, to: -2.55, amount: 0.8, soft: 0.2, heights: [1.2, 3.7, 4.7, 6], colors: ['#456f8f', '#ffc06e', '#b4c6cc', '#6396c4'] },
    weave: WEAVE,
    glows: [],
  },
  // Indoors: a workshop lit by its own lamps.
  'patch-shop': {
    background: '#2a1a1c',
    exposure: 1.25,
    sky: ['#e2c6ae', '#94664a', 1.45],
    key: { color: '#ffd9aa', power: 2.4, at: [-5, 9, 7] },
    rim: ['#c79cff', 0.4],
    fill: ['#ffe0bd', 0.85],
    haze: { from: -2.18, to: -2.6, amount: 0.86, heights: [0.6, 3.2, 4.6, 6], colors: ['#2a1b22', '#7a4a30', '#54312a', '#2e1c22'] },
    weave: WEAVE,
    glows: [lamp(-6.1, 3.3, -0.2, 0.9), lamp(-4.7, 3.3, -0.2, 0.9), lamp(-4.0, 3.43, -0.4, 1.3, [2.6, 3.4]), { at: [3.9, 3.9, 0.2], size: 0.1, color: LAMP, opacity: 0, light: [2, 3.6] }],
  },
  // Afternoon, a wind getting up: a clear pale sky.
  'laundry-lane': {
    background: '#5b93a5',
    exposure: 1.2,
    sky: ['#d6efff', '#b8a27c', 1.55],
    key: { color: '#fff1d2', power: 2.8, at: [-4, 9, 6.5] },
    rim: ['#a8e0ff', 0.6],
    fill: ['#fff2dd', 0.75],
    haze: { from: -2.18, to: -2.6, amount: 0.84, heights: [0.8, 3.4, 4.6, 5.9], colors: ['#28505c', '#9fcac4', '#84b8c4', '#5f97b0'] },
    weave: WEAVE,
    glows: [],
  },
  'patchwork-plaza': {
    background: '#2a1f45',
    exposure: 1.22,
    sky: ['#c3b4e6', '#b08562', 1.4],
    key: { color: '#ffc58c', power: 2.75, at: [-8, 6.2, 7] },
    rim: ['#8f86ff', 0.8],
    fill: ['#ffd0a8', 0.7],
    haze: { from: -2.18, to: -2.6, amount: 0.88, heights: [1.6, 3.7, 4.7, 5.9], colors: ['#2b2452', '#c9775a', '#7f4a72', '#3d316b'] },
    weave: WEAVE,
    glows: [
      { at: [4.0, 4.0, -0.1], size: 1.5, color: LAMP, opacity: 0.55, light: [3.2, 3.4], lit: 'lamp' },
      { at: [2.55, 4.2, -0.35], size: 1.1, color: LAMP, opacity: 0.45 },
      { at: [-5.1, 1.42, -1.2], size: 0.95, color: LAMP, opacity: 0.4 },
      { at: [-3.0, 1.42, -1.2], size: 0.95, color: LAMP, opacity: 0.4, light: [2.6, 3.6] },
      { at: [-0.9, 1.42, -1.2], size: 0.95, color: LAMP, opacity: 0.4 },
    ],
  },
  // Nightfall on the river: teal air, lamps on the water.
  'return-ferry': {
    background: '#13233f',
    exposure: 1.25,
    sky: ['#a6c6ea', '#6d8288', 1.45],
    key: { color: '#d2deff', power: 2.0, at: [-6, 8, 7] },
    rim: ['#7fd0ff', 0.7],
    fill: ['#ffdcb0', 0.95],
    haze: { from: -2.2, to: -2.65, amount: 0.86, soft: 1, heights: [0.6, 2.8, 4.2, 5.8], colors: ['#122c3c', '#37606a', '#2b4767', '#1e2a4e'] },
    weave: WEAVE,
    glows: [lamp(-5.35, 3.6, -0.4, 1.3, [2.4, 3.2]), lamp(-1.3, 3.6, -0.4, 1.3, [2.4, 3.2]), lamp(5.22, 3.18, -0.2, 1.2, [2.2, 2.8])],
    streaks: [{ at: [-0.75, 0.35, 0.1], size: [0.75, 1.7], opacity: 0.8 }, { at: [0.35, 0.4, 0.1], size: [0.5, 1.3], opacity: 0.55 }],
  },
  // Night in the dyehouse: indigo, one fire.
  'bellows-dyehouse': {
    background: '#141a3e',
    exposure: 1.25,
    sky: ['#aebcf4', '#74627e', 1.45],
    key: { color: '#ced6ff', power: 1.95, at: [-6, 8.5, 7] },
    rim: ['#7f9bff', 0.7],
    fill: ['#ffd6ad', 0.9],
    haze: { from: -2.2, to: -2.65, amount: 0.86, soft: 1, heights: [0.6, 2.8, 4.2, 5.8], colors: ['#141938', '#2f3f74', '#27325f', '#1a2044'] },
    weave: WEAVE,
    glows: [lamp(-5.35, 3.6, -0.4, 1.2), lamp(-1.3, 3.6, -0.4, 1.2, [2, 3]),
      // The coals the bellows feed.
      { at: [-5.85, 1.75, 0.3], size: 1.4, color: '#ff8a3c', opacity: 0.4, light: [2.6, 3], fire: true }],
  },
  // Deep night in the post office: only its lamps and windows.
  'inverted-post': {
    background: '#0f1830',
    exposure: 1.25,
    sky: ['#a9b8e2', '#6b6472', 1.35],
    key: { color: '#d0d8f6', power: 1.85, at: [-5, 9, 7] },
    rim: ['#8aa4ff', 0.6],
    fill: ['#ffd8ae', 0.95],
    haze: { from: -2.2, to: -2.45, amount: 0.7, heights: [0.4, 2.8, 4.2, 5.6], colors: ['#0f1a33', '#1f3a5e', '#1c2f55', '#151d3c'] },
    weave: WEAVE,
    glows: [lamp(-5.2, 4.25, -0.3, 1.7, [1.7, 3.4]), lamp(-6.1, 3.7, -0.3, 0.9), lamp(-4.2, 3.7, -0.3, 0.9), lamp(4.22, 3.7, -0.3, 0.9), lamp(5.15, 4.25, -0.3, 1.7, [1.7, 3.4])],
  },
  // First light: deep blue giving way to pink behind the houses.
  'quilt-reverse': {
    background: '#3a4a86',
    exposure: 1.22,
    sky: ['#cfcaf4', '#a98c90', 1.55],
    key: { color: '#ffdccf', power: 2.3, at: [-7, 7, 7] },
    rim: ['#a9a4ff', 0.6],
    fill: ['#ffe6da', 0.8],
    haze: { from: -3.0, to: -5.8, amount: 0.9, soft: 1, heights: [-0.4, 1.7, 3.1, 4.7], colors: ['#33406f', '#ee9f8c', '#8a73a8', '#354684'] },
    // Turned to the front the sun is up: the night's walk ends at home.
    front: { from: -2.12, to: -2.46, amount: 0.92, heights: [0.6, 2.9, 4.0, 5.4], colors: ['#55709a', '#ffa552', '#f6b48c', '#8fb6de'] },
    weave: WEAVE,
    glows: [lamp(-5.0, 2.75, -2.2, 1.6), lamp(5.0, 2.75, -2.2, 1.6)],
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
  private readonly lamps: { sprite: THREE.Sprite; light?: THREE.PointLight; opacity: number; power: number; lit: boolean; fire: boolean; fades: boolean }[] = [];
  private readonly streaks: { sprite: THREE.Sprite; opacity: number; width: number }[] = [];
  private readonly uniforms: Record<string, { value: unknown }>;
  /** Lamp halos add up stronger when the picture is mixed before tone mapping (render/fx.ts). */
  halo = 1;
  private detail = true;
  private haze?: Haze;
  private frame = 0;

  /** `room`: the back layer; lamps in front of it fade with the rest of what hides it. */
  constructor(
    private readonly look: Look,
    room?: { z: number; minX: number; maxX: number },
  ) {
    this.uniforms = {
      weaveMap: { value: reliefTexture(256, weaveHeight, 2.2) },
      puckerMap: { value: reliefTexture(64, pucker, 1) },
      weaveTile: { value: look.weave.tile },
      weaveDepth: { value: look.weave.depth },
      hazeDepth: { value: new THREE.Vector4() },
      hazeHeights: { value: new THREE.Vector4() },
      hazeColors: { value: [] },
    };
    this.setHaze(look.haze);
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
      this.lamps.push({ sprite, light, opacity: g.opacity, power: g.light?.[0] ?? 0, lit: g.lit === 'lamp', fire: !!g.fire, fades: !!room && g.at[2] > room.z && g.at[0] > room.minX - 0.9 && g.at[0] < room.maxX + 0.9 });
    }
    const broken = look.streaks?.length ? streakTexture() : null;
    for (const k of look.streaks ?? []) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: broken, color: '#ffbe5e', transparent: true, depthWrite: false, opacity: k.opacity }),
      );
      sprite.position.set(...k.at);
      sprite.scale.set(k.size[0], k.size[1], 1);
      this.root.add(sprite);
      this.streaks.push({ sprite, opacity: k.opacity, width: k.size[0] });
    }
  }

  /** Dress what is in the scene. Models that load late are picked up by a look now and then. */
  update(scene: THREE.Scene, o: { lampOn: boolean; time: number; inside: number; front: boolean }): void {
    const { lampOn, time } = o;
    this.setHaze((o.front && this.look.front) || this.look.haze);
    if (this.frame++ % 20 === 0) this.dress(scene);
    this.lamps.forEach((l, i) => {
      const flicker = l.fire ? 0.12 * Math.sin(time * 9.1) + 0.09 * Math.sin(time * 14.3 + 1) : 0.06 * Math.sin(time * 2.3 + i * 1.7);
      const on = o.front || (l.lit && !lampOn) ? 0 : (1 + flicker) * (l.fades ? 1 - o.inside : 1);
      l.sprite.material.opacity = l.opacity * on * this.halo;
      if (l.light) l.light.intensity = l.power * on;
    });
    this.streaks.forEach((k, i) => {
      k.sprite.material.opacity = k.opacity * (0.85 + 0.15 * Math.sin(time * 1.7 + i * 2));
      k.sprite.scale.x = k.width * (1 + 0.12 * Math.sin(time * 1.1 + i));
    });
  }

  private setHaze(h: Haze): void {
    if (this.haze === h) return;
    this.haze = h;
    this.uniforms.hazeDepth.value = new THREE.Vector4(h.from, h.to, h.amount, h.soft ?? 0.35);
    this.uniforms.hazeHeights.value = new THREE.Vector4(...h.heights);
    this.uniforms.hazeColors.value = h.colors.map((c) => new THREE.Color(c));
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
    const wide = new Map<THREE.MeshStandardMaterial, { size: number; back: number }>();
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
        const w = wide.get(m) ?? { size: 0, back: Infinity };
        w.size = Math.max(w.size, size.x, size.y);
        w.back = Math.min(w.back, box.min.z);
        wide.set(m, w);
      }
    };
    visit(scene);
    for (const [m, w] of wide) {
      this.seen.add(m);
      const patches: Patch[] = [];
      // Small things and figures keep their own finer pattern: these threads would swallow them.
      if (m.map && m.roughness > 0.6 && m.metalness < 0.2 && !m.normalMap && w.size > 0.75 && !grainy(m.map)) patches.push('weave');
      // Per pixel from there on: a material that reaches from the back to the front only changes at the back.
      if (w.back < Math.max(this.look.haze.from, this.look.front?.from ?? -Infinity) && !m.emissive.getHex()) patches.push('haze');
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
        f += 'varying vec3 vHazeP;\nuniform vec4 hazeDepth;\nuniform vec4 hazeHeights;\nuniform vec3 hazeColors[4];\n';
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
    float far = hazeDepth.z * smoothstep( 0.0, hazeDepth.w, back );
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

/** Short flat dashes that thin out toward both ends: a lamp broken up by small waves. */
function streakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 13; k++) {
    const y = 5 + k * 9.6;
    const w = (18 + 26 * Math.abs(Math.sin(k * 2.4))) * (1 - 0.5 * Math.abs(k / 6 - 1));
    const x = 32 + 7 * Math.sin(k * 1.9);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, `rgba(255,255,255,${0.95 - 0.5 * (k / 12)})`);
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.save();
    g.translate(x, y);
    g.scale(w / 2, 3.4);
    g.fillStyle = r;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
