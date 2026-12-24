/**
 * Render quality fallback (H01 §18.9). The official models stay as they are; on a software renderer
 * or a machine that can't keep up, the shadow pass goes first, then part of the resolution.
 *
 * Steps: 0 full (shadows, full resolution), 1 no shadows, 2 no shadows and a lower resolution.
 * It only ever steps down during a visit, so the picture never flickers between settings.
 * ?quality=high keeps step 0 whatever happens; ?quality=low starts at step 2.
 */

export type QualityMode = 'auto' | 'high' | 'low';
export type QualityStep = 0 | 1 | 2;

/** SwiftShader (headless Chrome), llvmpipe (Mesa), Microsoft Basic Render Driver: no GPU. */
export const isSoftwareGpu = (renderer: string): boolean =>
  /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);

export function qualityMode(search: string): QualityMode {
  const q = new URLSearchParams(search).get('quality');
  return q === 'high' || q === 'low' ? q : 'auto';
}

/** Seconds after loading before FPS counts (shader compiles, first texture uploads). */
export const QUALITY_SETTLE = 3;
/** Seconds of frames per measurement. */
export const QUALITY_WINDOW = 4;
/** Below this average FPS over a window, step down once. */
export const QUALITY_MIN_FPS = 20;

/**
 * Pixels drawn per CSS pixel. A phone's picture is small, so it gets all of a 3x screen (a cap of 2
 * left it stretched and soft); a wide desktop canvas stops at 2. The low step keeps about 1000 pixels
 * across, so a phone never falls to a third of its screen (H01 §18.55).
 */
export function pixelRatio(step: QualityStep, screen: number, cssWidth: number): number {
  const w = Math.max(1, cssWidth);
  const cap = step === 2 ? Math.max(1, 1000 / w) : Math.max(2, 1800 / w);
  return Math.min(screen || 1, 3, cap);
}

export class QualityGuard {
  step: QualityStep = 0;
  /** Why the current step was chosen ('' at full quality). */
  reason = '';
  private age = 0;
  private windowTime = 0;
  private windowFrames = 0;

  constructor(
    readonly mode: QualityMode,
    gpu: string,
    private readonly apply: (step: QualityStep) => void,
  ) {
    if (mode === 'low') this.set(2, '?quality=low');
    else if (mode === 'auto' && isSoftwareGpu(gpu)) this.set(1, '軟體渲染');
    else apply(0);
  }

  /** Call once per rendered frame with the real (uncapped) seconds since the last frame. */
  frame(realDt: number): void {
    if (this.mode !== 'auto' || this.step >= 2 || !(realDt > 0)) return;
    this.age += realDt;
    if (this.age < QUALITY_SETTLE) return;
    this.windowTime += realDt;
    this.windowFrames++;
    if (this.windowTime < QUALITY_WINDOW) return;
    const fps = this.windowFrames / this.windowTime;
    this.windowTime = 0;
    this.windowFrames = 0;
    if (fps < QUALITY_MIN_FPS) this.set((this.step + 1) as QualityStep, `FPS ${fps.toFixed(1)} 偏低`);
  }

  private set(step: QualityStep, reason: string): void {
    this.step = step;
    this.reason = reason;
    this.apply(step);
  }
}
