import { describe, expect, it } from 'vitest';
import { QUALITY_SETTLE, QUALITY_WINDOW, QualityGuard, isSoftwareGpu, pixelRatio, qualityMode, type QualityStep } from '../src/render/quality';

const SWIFT = 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)';
const GPU = 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)';

/** Feed `seconds` of frames at `fps`. */
function run(g: QualityGuard, fps: number, seconds: number) {
  for (let t = 0; t < seconds; t += 1 / fps) g.frame(1 / fps);
}

describe('render quality fallback (H01 §18.9)', () => {
  it('recognises software renderers', () => {
    expect(isSoftwareGpu(SWIFT)).toBe(true);
    expect(isSoftwareGpu('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true);
    expect(isSoftwareGpu('Microsoft Basic Render Driver')).toBe(true);
    expect(isSoftwareGpu(GPU)).toBe(false);
    expect(isSoftwareGpu('Apple M2')).toBe(false);
  });

  it('reads ?quality', () => {
    expect(qualityMode('?quality=high')).toBe('high');
    expect(qualityMode('?level=patch-shop&quality=low')).toBe('low');
    expect(qualityMode('?quality=ultra')).toBe('auto');
    expect(qualityMode('')).toBe('auto');
  });

  it('a real GPU keeps shadows while FPS is fine', () => {
    const steps: QualityStep[] = [];
    const g = new QualityGuard('auto', GPU, (s) => steps.push(s));
    run(g, 60, 20);
    expect(g.step).toBe(0);
    expect(steps).toEqual([0]);
  });

  it('a software renderer starts without shadows', () => {
    const g = new QualityGuard('auto', SWIFT, () => {});
    expect(g.step).toBe(1);
    expect(g.reason).toBe('軟體渲染');
  });

  it('steps down once per slow window, never back up, and ignores the loading seconds', () => {
    const steps: QualityStep[] = [];
    const g = new QualityGuard('auto', GPU, (s) => steps.push(s));
    run(g, 5, QUALITY_SETTLE - 0.5); // slow while loading: ignored
    expect(g.step).toBe(0);
    run(g, 5, 0.5 + QUALITY_WINDOW + 0.3);
    expect(g.step).toBe(1);
    run(g, 60, 10); // faster again: stays down (no flicker)
    expect(g.step).toBe(1);
    run(g, 8, 2 * QUALITY_WINDOW + 0.3); // the first window may still hold fast frames
    expect(g.step).toBe(2);
    run(g, 2, 30);
    expect(steps).toEqual([0, 1, 2]);
  });

  it('?quality=high never steps down; ?quality=low starts at the bottom', () => {
    const hi = new QualityGuard('high', SWIFT, () => {});
    run(hi, 3, 30);
    expect(hi.step).toBe(0);
    expect(new QualityGuard('low', GPU, () => {}).step).toBe(2);
  });
});

describe('shadow flags from glTF extras', () => {
  it('castShadow: false on a node turns casting off for it and everything under it', async () => {
    const THREE = await import('three');
    const { setShadows } = await import('../src/render/assets');
    const root = new THREE.Group();
    const wall = new THREE.Mesh();
    const backdrop = new THREE.Group();
    backdrop.userData.castShadow = false;
    const cloth = new THREE.Mesh();
    backdrop.add(cloth);
    const label = new THREE.Mesh();
    label.userData.curioLabel = true;
    root.add(wall, backdrop, label);
    setShadows(root, (o) => !!o.userData.curioLabel);
    expect([wall.castShadow, wall.receiveShadow]).toEqual([true, true]);
    expect([cloth.castShadow, cloth.receiveShadow]).toEqual([false, true]);
    expect([label.castShadow, label.receiveShadow]).toEqual([false, false]);
  });
});

describe('sharpness (H01 §18.55)', () => {
  it('fills a phone screen, and stays sharp enough when slowed down', () => {
    expect(pixelRatio(0, 3, 582)).toBe(3);
    expect(pixelRatio(0, 3, 380)).toBe(3);
    expect(pixelRatio(2, 3, 582) * 582).toBeCloseTo(1000);
  });

  it('leaves a desktop as it was', () => {
    expect(pixelRatio(0, 1, 1250)).toBe(1);
    expect(pixelRatio(0, 2, 1250)).toBe(2);
    expect(pixelRatio(1, 3, 1250)).toBe(2);
    expect(pixelRatio(2, 2, 1250)).toBe(1);
  });
});
