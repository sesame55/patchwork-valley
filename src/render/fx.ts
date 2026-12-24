import * as THREE from 'three';
import type { Look } from './look';

/**
 * Two looks to try out (H01 §18.54), only loaded with ?fx in the address; the game without it is
 * drawn exactly as before.
 *
 *  - glow: soft light that leads the way. Shafts under the lamps (or slanting in by day), drifting
 *    specks, a trail of lights from the worker toward the current goal, a gentle bloom.
 *  - print: the picture as if printed on paper. A thin ink line that wanders and is redrawn five times
 *    a second, grain and faint dots in the shade. Only the ink moves: the picture under it stays sharp.
 *
 * ?fx or ?fx=glow,print shows both, ?fx=glow or ?fx=print one, ?fx=none starts plain with the button.
 */
export interface FxMode {
  glow: boolean;
  print: boolean;
}

/** null: not trying anything out. */
export function fxMode(search: string): FxMode | null {
  const v = new URLSearchParams(search).get('fx');
  if (v === null) return null;
  if (v === 'none') return { glow: false, print: false };
  const names = v.split(',');
  const m = { glow: names.includes('glow'), print: names.includes('print') };
  return m.glow || m.print ? m : { glow: true, print: true };
}

export const FX_STEPS: { label: string; value: string; mode: FxMode }[] = [
  { label: '原本', value: 'none', mode: { glow: false, print: false } },
  { label: '微光', value: 'glow', mode: { glow: true, print: false } },
  { label: '紙紋', value: 'print', mode: { glow: false, print: true } },
  { label: '兩種一起', value: 'glow,print', mode: { glow: true, print: true } },
];

export const fxStep = (m: FxMode): number => FX_STEPS.findIndex((s) => s.mode.glow === m.glow && s.mode.print === m.print);

/** Drawings a second for the wandering edges and the grain. */
const BOIL = 5;
const TRAIL = 12;
const RING = 6;
/** How far ahead the trail reaches: it shows the way, it does not walk the level for you. */
const REACH = 3.4;

export interface FxFrame {
  time: number;
  dt: number;
  player: { x: number; y: number };
  /** How far back the worker stands (the back layer). */
  z: number;
  target: { x: number; y: number } | null;
  /** 0…1, inside the back layer. */
  inside: number;
  /** Level 8's ending shows the sunny side: no lamps there. */
  front: boolean;
}

export class FxView {
  readonly root = new THREE.Group();
  private readonly shafts: { mat: THREE.ShaderMaterial; power: number }[] = [];
  private readonly specks: THREE.Points;
  private readonly speckMat: THREE.ShaderMaterial;
  private readonly home: { x: number; y: number; z: number; s: number; p: number }[] = [];
  private readonly halo: THREE.Mesh;
  private readonly lantern?: THREE.PointLight;
  private readonly night: boolean;
  private readonly goal = { x: 0, y: 0, on: 0, set: false };
  private readonly still: boolean;

  private readonly scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  private readonly bright = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly pick: THREE.ShaderMaterial;
  private readonly join: THREE.ShaderMaterial;
  private readonly size = new THREE.Vector2();
  private readonly spot = new THREE.Vector3();

  constructor(
    public mode: FxMode,
    look: Look | undefined,
  ) {
    this.still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const lamps = (look?.glows ?? []).filter((g) => !g.fire && g.opacity > 0);
    this.night = lamps.length > 0;
    const warm = '#ffc27a';
    if (this.night) for (const g of lamps) this.addShaft(g.at[0], g.at[1] + 0.05, g.at[2] - 0.12, 0.3, 1.5, 2.5, 0, warm, g.light ? 0.3 : 0.16);
    else for (const [x, w, a] of [[-4.6, 1.1, 0.15], [-2.2, 0.6, 0.1], [0.9, 1.4, 0.14], [3.9, 0.8, 0.1]]) this.addShaft(x, 6.6, -1.75, w * 0.7, w * 1.5, 7.5, 0.5, '#fff0c4', a);

    const n = 46 + TRAIL + RING;
    const r = mulberry(7);
    for (let i = 0; i < 46; i++) this.home.push({ x: -6.4 + 12.8 * r(), y: 0.3 + 5 * r(), z: -0.9 + 1.5 * r(), s: 0.05 + 0.06 * r(), p: r() * 6.28 });
    const g = new THREE.BufferGeometry();
    for (const [name, k] of [['position', 3], ['size', 1], ['tint', 4]] as const) {
      const a = new THREE.BufferAttribute(new Float32Array(n * k), k);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    this.speckMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { unit: { value: 100 } },
      vertexShader: `attribute float size; attribute vec4 tint; varying vec4 vTint; uniform float unit;
        void main(){ vTint = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = max(1.0, size * unit); }`,
      fragmentShader: `varying vec4 vTint;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float core = smoothstep(0.34, 0.12, d); float soft = pow(max(0.0, 1.0 - d), 2.2);
          gl_FragColor = vec4(vTint.rgb * (core * 0.85 + soft * 0.6), vTint.a); }`,
    });
    this.specks = new THREE.Points(g, this.speckMat);
    this.specks.frustumCulled = false;
    this.specks.renderOrder = 5;

    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 2.3),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { power: { value: this.night ? 0.12 : 0.05 }, color: { value: new THREE.Color(warm) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vUv; uniform float power; uniform vec3 color;
          void main(){ float d = min(1.0, length(vUv - 0.5) * 2.0); gl_FragColor = vec4(color, power * pow(1.0 - d, 2.0)); }`,
      }),
    );
    this.root.add(this.specks, this.halo);
    if (this.night) {
      this.lantern = new THREE.PointLight(warm, 0, 2.8, 1.5);
      this.root.add(this.lantern);
    }
    this.root.name = 'fx';

    const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const plain = { vertexShader, depthTest: false, depthWrite: false };
    this.pick = new THREE.ShaderMaterial({
      ...plain,
      toneMapped: false,
      uniforms: { map: { value: this.scene.texture }, px: { value: new THREE.Vector2() } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 px;
        void main(){
          vec3 c = vec3(0.0);
          for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0; c += min(texture2D(map, vUv + o * px).rgb, vec3(4.0)); }
          c *= 0.25;
          float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * smoothstep(0.7, 1.3, l), 1.0);
        }`,
    });
    this.join = new THREE.ShaderMaterial({
      ...plain,
      uniforms: {
        map: { value: this.scene.texture },
        bloom: { value: this.bright.texture },
        noise: { value: noiseTexture() },
        view: { value: new THREE.Vector2(1, 1) },
        glow: { value: 0 },
        print: { value: 0 },
        night: { value: this.night ? 1 : 0 },
        tick: { value: new THREE.Vector2() },
        focus: { value: new THREE.Vector2(0.5, 0.5) },
      },
      fragmentShader: JOIN,
    });
    this.quad.frustumCulled = false;
  }

  /** Any effect showing: otherwise the scene goes straight to the screen, as without ?fx. */
  get on(): boolean {
    return this.mode.glow || this.mode.print;
  }

  update(f: FxFrame): void {
    this.root.visible = this.mode.glow && !f.front;
    if (this.lantern) this.lantern.intensity = this.root.visible ? 1.5 : 0;
    this.spot.set(f.player.x, f.player.y + 0.45, f.z);
    if (!this.root.visible) return;
    const t = this.still ? 0 : f.time;
    const outside = 1 - f.inside;
    for (const s of this.shafts) s.mat.uniforms.power.value = s.power * outside * (0.88 + 0.12 * Math.sin(t * 0.6 + s.power * 40));
    this.halo.position.set(f.player.x, f.player.y + 0.45, f.z - 0.32);
    this.lantern?.position.set(f.player.x, f.player.y + 0.6, f.z + 0.75);

    const goal = this.goal;
    if (f.target) {
      const k = goal.set && goal.on > 0.05 ? Math.min(1, f.dt * 3) : 1;
      goal.x += (f.target.x - goal.x) * k;
      goal.y += (f.target.y - goal.y) * k;
      goal.set = true;
    }
    goal.on += ((f.target ? 1 : 0) - goal.on) * Math.min(1, f.dt * 2);

    const g = this.specks.geometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const size = g.getAttribute('size') as THREE.BufferAttribute;
    const tint = g.getAttribute('tint') as THREE.BufferAttribute;
    const cool = this.night ? [0.45, 0.95, 0.85] : [1, 0.94, 0.72];
    let i = 0;
    for (const h of this.home) {
      const a = (this.night ? 0.55 : 0.32) * (0.35 + 0.65 * Math.max(0, Math.sin(t * 0.7 + h.p * 3))) * outside;
      pos.setXYZ(i, h.x + 0.35 * Math.sin(t * 0.21 + h.p), h.y + 0.25 * Math.sin(t * 0.33 + h.p * 2), h.z);
      size.setX(i, h.s * 1.5);
      tint.setXYZW(i++, cool[0], cool[1], cool[2], a);
    }
    const from = { x: f.player.x, y: f.player.y + 0.5 };
    const dx = goal.x - from.x;
    const dy = goal.y + 0.45 - from.y;
    const far = Math.hypot(dx, dy);
    const part = Math.min(1, REACH / Math.max(far, 0.001));
    for (let k = 0; k < TRAIL; k++) {
      const u = (t * 0.13 + k / TRAIL) % 1;
      const w = u * part;
      const wave = 0.13 * Math.sin(u * 9 + t * 1.1 + k);
      pos.setXYZ(i, from.x + dx * w, from.y + dy * w + 0.38 * Math.sin(Math.PI * u) + wave, 0.62);
      size.setX(i, 0.3 - 0.1 * u);
      // Close by, a few are enough.
      const some = k * 5 % TRAIL < 3 + (TRAIL * far) / REACH ? 1 : 0;
      tint.setXYZW(i++, 1, 0.66, 0.24, some * goal.on * Math.min(1, far / 1.2) * Math.sin(Math.PI * Math.min(1, u * 1.05)) * 0.95);
    }
    for (let k = 0; k < RING; k++) {
      const a = t * 0.8 + (k / RING) * Math.PI * 2;
      pos.setXYZ(i, goal.x + 0.42 * Math.cos(a), goal.y + 0.42 + 0.3 * Math.sin(a * 1.3 + k), 0.62);
      size.setX(i, 0.24);
      tint.setXYZW(i++, 1, 0.7, 0.3, goal.on * (0.55 + 0.35 * Math.sin(t * 2 + k * 2)));
    }
    pos.needsUpdate = size.needsUpdate = tint.needsUpdate = true;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.OrthographicCamera, time: number): void {
    renderer.getDrawingBufferSize(this.size);
    const { x: w, y: h } = this.size;
    this.speckMat.uniforms.unit.value = (h * camera.zoom) / (camera.top - camera.bottom);
    if (!this.on) {
      renderer.render(scene, camera);
      return;
    }
    if (this.scene.width !== w || this.scene.height !== h) {
      this.scene.setSize(w, h);
      this.bright.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    }
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    if (this.mode.glow) {
      this.pick.uniforms.px.value.set(1 / w, 1 / h);
      this.quad.material = this.pick;
      renderer.setRenderTarget(this.bright);
      renderer.render(this.quad, this.flat);
    }
    const u = this.join.uniforms;
    const dpr = renderer.getPixelRatio();
    // On a phone the whole print is smaller, not only the picture on it.
    const small = Math.min(1, Math.max(0.5, w / dpr / 1250));
    u.view.value.set(w / dpr / small, h / dpr / small);
    u.glow.value = this.mode.glow ? 1 : 0;
    u.print.value = this.mode.print ? 1 : 0;
    const n = this.still ? 0 : Math.floor(time * BOIL) % 64;
    u.tick.value.set((n * 0.381966) % 1, (n * 0.754878) % 1);
    this.spot.project(camera);
    u.focus.value.set(this.spot.x * 0.5 + 0.5, this.spot.y * 0.5 + 0.5);
    this.quad.material = this.join;
    renderer.setRenderTarget(before);
    renderer.render(this.quad, this.flat);
    renderer.shadowMap.autoUpdate = shadows;
  }

  /** Light falling from (x, y), `top` wide there and `foot` wide after `long`; `lean` in radians. */
  private addShaft(x: number, y: number, z: number, top: number, foot: number, long: number, lean: number, color: string, power: number): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { power: { value: power }, color: { value: new THREE.Color(color) }, taper: { value: top / foot } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vUv; uniform float power; uniform float taper; uniform vec3 color;
        void main(){ float half_ = mix(1.0, taper, vUv.y); float d = abs(vUv.x - 0.5) * 2.0 / half_;
          float a = pow(max(0.0, 1.0 - d), 1.4) * smoothstep(0.0, 0.7, vUv.y) * smoothstep(1.0, 0.93, vUv.y);
          gl_FragColor = vec4(color, power * a); }`,
    });
    const g = new THREE.PlaneGeometry(foot, long);
    g.translate(0, -long / 2, 0);
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, y, z);
    m.rotation.z = lean;
    m.renderOrder = 4;
    this.shafts.push({ mat, power });
    this.root.add(m);
  }
}

const JOIN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D map, bloom, noise;
uniform vec2 view, tick, focus;
uniform float glow, print, night;

vec3 halo( vec2 uv ) {
  vec3 c = vec3( 0.0 );
  float w = 0.0;
  for ( int i = 1; i < 6; i++ ) {
    float lod = float( i );
    vec2 r = exp2( lod ) * 4.0 / view * 0.5;
    float k = 1.0 / ( 1.0 + 0.35 * lod );
    c += k * ( textureLod( bloom, uv + r * vec2( 0.7, 0.3 ), lod ).rgb + textureLod( bloom, uv + r * vec2( -0.3, 0.7 ), lod ).rgb
      + textureLod( bloom, uv + r * vec2( -0.7, -0.3 ), lod ).rgb + textureLod( bloom, uv + r * vec2( 0.3, -0.7 ), lod ).rgb );
    w += 4.0 * k;
  }
  return c / w;
}

void main() {
  vec2 p = vUv * view;
  vec3 c = texture2D( map, vUv ).rgb;
  vec2 e = 1.0 / view;
  // Straight from the drawn pixel, and a little crisper than it was drawn.
  vec3 near = 0.25 * ( texture2D( map, vUv + vec2( e.x, 0.0 ) ).rgb + texture2D( map, vUv - vec2( e.x, 0.0 ) ).rgb
    + texture2D( map, vUv + vec2( 0.0, e.y ) ).rgb + texture2D( map, vUv - vec2( 0.0, e.y ) ).rgb );
  float lit = max( c.r, max( c.g, c.b ) );
  c = max( c * 0.6, c + clamp( ( c - near ) * 0.45, -0.12, 0.12 ) * ( 1.0 - smoothstep( 0.8, 1.4, lit ) ) );
  float edge = 0.0;
  if ( print > 0.0 ) {
    // The ink is drawn again and again: slow bends stay, the small shake changes with every drawing.
    vec2 bend = texture2D( noise, p / 5200.0 ).xy - 0.5;
    vec2 shake = texture2D( noise, p / 2300.0 + tick ).xy - 0.5;
    // Quieter round the worker, so the face stays clear.
    float calm = mix( 0.25, 1.0, smoothstep( 0.07, 0.16, length( ( vUv - focus ) * vec2( view.x / view.y, 1.0 ) ) ) );
    vec2 uv = vUv + calm * ( bend * 2.2 + shake * 1.8 ) / view;
    vec3 a = texture2D( map, uv + vec2( e.x, 0.0 ) ).rgb, b = texture2D( map, uv - vec2( e.x, 0.0 ) ).rgb;
    vec3 d = texture2D( map, uv + vec2( 0.0, e.y ) ).rgb, f = texture2D( map, uv - vec2( 0.0, e.y ) ).rgb;
    vec3 rise = ( abs( a - b ) + abs( d - f ) ) / ( a + b + d + f + 0.12 );
    edge = smoothstep( 0.3, 0.85, max( rise.r, max( rise.g, rise.b ) ) * 2.0 );
    // The pencil presses now harder, now lighter.
    edge *= calm * ( 0.6 + 0.8 * texture2D( noise, p / 1700.0 + tick.yx ).z );
    // Ink goes on the darker side: a white thread stays white.
    vec3 mean = 0.25 * ( a + b + d + f );
    vec3 luma = vec3( 0.3, 0.59, 0.11 );
    edge *= 1.0 - smoothstep( 0.0, 0.25, dot( c - mean, luma ) / ( dot( mean, luma ) + 0.02 ) );
    // Light has no outline.
    vec3 top = max( max( a, b ), max( d, f ) );
    edge *= 1.0 - smoothstep( 0.75, 1.3, max( top.r, max( top.g, top.b ) ) );
  }
  if ( glow > 0.0 ) {
    // The rest of the night steps back a little, so what is lit leads the eye.
    vec2 q = ( vUv - focus ) * vec2( view.x / view.y, 1.0 );
    float away = smoothstep( 0.35, 1.25, length( q ) );
    c *= mix( vec3( 1.0 ), mix( vec3( 0.9 ), vec3( 0.6, 0.72, 0.84 ), night ), away );
    c += halo( vUv ) * mix( 0.18, 0.42, night );
  }
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  if ( print > 0.0 ) {
    vec3 o = gl_FragColor.rgb;
    float l = dot( o, vec3( 0.3, 0.59, 0.11 ) );
    o *= 1.0 - 0.5 * clamp( edge, 0.0, 1.0 );
    // Dots in the shade, on a slant like a screen print.
    vec2 r = mat2( 0.7071, -0.7071, 0.7071, 0.7071 ) * p / 3.6;
    vec2 cell = fract( r ) - 0.5;
    float dotted = smoothstep( 0.42, 0.24, length( cell ) );
    o *= 1.0 - 0.1 * dotted * smoothstep( 0.42, 0.12, l );
    // Ink never gets blacker than the paper lets it, and lies unevenly.
    o = mix( vec3( 0.025, 0.02, 0.03 ), vec3( 1.0, 0.985, 0.955 ), o );
    o *= 1.0 + 0.1 * ( texture2D( noise, p / 9000.0 + 0.37 ).z - 0.5 );
    o += 0.05 * ( texture2D( noise, p / 256.0 + tick ).x - 0.5 ) * ( 1.0 - 0.4 * l );
    float speck = texture2D( noise, p / 640.0 + 0.61 ).w;
    o = mix( o, vec3( 0.96, 0.92, 0.84 ), 0.16 * smoothstep( 0.93, 0.99, speck ) );
    gl_FragColor.rgb = o;
  }
}`;

function noiseTexture(): THREE.DataTexture {
  const r = mulberry(11);
  const px = new Uint8Array(256 * 256 * 4);
  for (let i = 0; i < px.length; i++) px[i] = Math.floor(r() * 256);
  const t = new THREE.DataTexture(px, 256, 256);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
