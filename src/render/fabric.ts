import * as THREE from 'three';

/** Palette from the art handoff: indigo heavy cloth, warm yellow platforms, coarse thread, brass eyelets. */
export const PALETTE = {
  indigo: '#2e3f7c',
  indigoDeep: '#1f2b58',
  felt: '#e8b552',
  feltDark: '#c48d34',
  thread: '#f3e2bd',
  brass: '#c9a14a',
  jade: '#7fcfae',
  sheet: '#d9c7a3',
  sheetLining: '#9fc7c0',
  flap: '#b3523d',
  door: '#a8453a',
  wood: '#8a5a35',
  /** Workshop timber (H01: honey wood + dark red cotton). */
  honey: '#c9913f',
  backdrop: '#26345f',
};

interface FabricOptions {
  base: string;
  accent: string;
  /** Pixels per weave cell. */
  cell?: number;
  /** Draw a running stitch around the border. */
  border?: string;
  size?: number;
  repeat?: [number, number];
}

const cache = new Map<string, THREE.CanvasTexture>();

/** Procedural woven-cloth texture: crossing threads, slight fibre noise, optional stitched border. */
export function fabricTexture(o: FabricOptions): THREE.CanvasTexture {
  const key = JSON.stringify(o);
  const hit = cache.get(key);
  if (hit) return hit;
  const size = o.size ?? 256;
  const cell = o.cell ?? 8;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.fillStyle = o.base;
  g.fillRect(0, 0, size, size);
  // Weave: alternating over/under thread bands.
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const over = ((x + y) / cell) % 2 === 0;
      g.globalAlpha = 0.13;
      g.fillStyle = over ? '#ffffff' : '#000000';
      if (over) g.fillRect(x, y + 1, cell, cell - 2);
      else g.fillRect(x + 1, y, cell - 2, cell);
    }
  }
  g.globalAlpha = 0.08;
  g.fillStyle = o.accent;
  for (let y = 0; y < size; y += cell * 4) g.fillRect(0, y, size, 2);
  // Fibre speckle.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < size * 6; i++) {
    g.globalAlpha = 0.05 + rnd() * 0.06;
    g.fillStyle = rnd() > 0.5 ? '#fff8e8' : '#0c0f20';
    g.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1);
  }
  if (o.border) {
    g.globalAlpha = 0.95;
    g.strokeStyle = o.border;
    g.lineWidth = size / 64;
    g.setLineDash([size / 22, size / 30]);
    const m = size / 14;
    g.strokeRect(m, m, size - 2 * m, size - 2 * m);
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (o.repeat) tex.repeat.set(o.repeat[0], o.repeat[1]);
  cache.set(key, tex);
  return tex;
}

export function clothMaterial(o: FabricOptions, extra: THREE.MeshStandardMaterialParameters = {}) {
  const map = fabricTexture(o).clone();
  map.needsUpdate = true;
  if (o.repeat) map.repeat.set(o.repeat[0], o.repeat[1]);
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0, ...extra });
}

export function plain(color: string, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...extra });
}

export const brass = () => new THREE.MeshStandardMaterial({ color: PALETTE.brass, roughness: 0.35, metalness: 0.85 });

/** Patchwork quilt backdrop. */
export function quiltTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const colors = ['#2a3a6e', '#33467e', '#263463', '#3b4a7a', '#2f3d6b', '#45507d', '#324373'];
  const cw = 128;
  const ch = 128;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < h; y += ch) {
    for (let x = 0; x < w; x += cw) {
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      g.fillRect(x, y, cw, ch);
      if (rnd() > 0.7) {
        g.fillStyle = '#ffffff10';
        for (let i = 0; i < cw; i += 12) g.fillRect(x + i, y, 4, ch);
      }
      g.strokeStyle = '#c9b78a55';
      g.lineWidth = 3;
      g.setLineDash([10, 9]);
      g.strokeRect(x + 6, y + 6, cw - 12, ch - 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function canvasTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Thick rope wound around the spool: slanted twisted strands in rows. */
export function ropeTexture(base = '#8e3423'): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const rows = 9;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    // Groove between windings.
    g.fillStyle = '#3e130b';
    g.globalAlpha = 0.55;
    g.fillRect(0, y, w, 2);
    // Twisted strands.
    for (let x = -rh; x < w + rh; x += 9) {
      g.globalAlpha = 0.28;
      g.strokeStyle = '#d0704f';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, y + rh - 2);
      g.lineTo(x + rh * 0.7, y + 3);
      g.stroke();
      g.globalAlpha = 0.25;
      g.strokeStyle = '#4a170d';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + 4, y + rh - 2);
      g.lineTo(x + 4 + rh * 0.7, y + 3);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  return canvasTexture(c);
}

/** Patchwork cap: alternating rust and olive panels joined by cream running stitches. */
export function patchworkTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const colors = ['#9a3f24', '#6e7536', '#8a3520', '#77803d', '#a5482a', '#66702f'];
  const panels = colors.length;
  const pw = w / panels;
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < panels; i++) {
    g.fillStyle = colors[i];
    g.fillRect(i * pw, 0, pw + 1, h);
    // Coarse knit speckle.
    for (let k = 0; k < 900; k++) {
      g.globalAlpha = 0.12;
      g.fillStyle = rnd() > 0.5 ? '#f4d9a8' : '#1c0f08';
      g.fillRect(i * pw + rnd() * pw, rnd() * h, 2, 1 + rnd() * 2);
    }
    g.globalAlpha = 1;
  }
  // Cross-stitches along seams.
  g.strokeStyle = '#ecd8a8';
  g.lineWidth = 4;
  for (let i = 0; i <= panels; i++) {
    const x = i * pw;
    for (let y = 10; y < h; y += 22) {
      g.beginPath();
      g.moveTo(x - 7, y);
      g.lineTo(x + 7, y + 8);
      g.stroke();
    }
  }
  // A horizontal patch seam.
  g.setLineDash([12, 9]);
  g.beginPath();
  g.moveTo(0, h * 0.62);
  g.lineTo(w, h * 0.62);
  g.stroke();
  return canvasTexture(c);
}
