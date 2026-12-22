import type { Game } from '../game/game';
import type { LoadedAssets } from '../render/assets';
import type { QualityGuard } from '../render/quality';
import { modelLoads } from '../render/models';
import type { GameView } from '../render/view';

/**
 * Developer performance panel (H01 §18.9). Off by default; ?debug opens it on load and the ` key
 * (Backquote) toggles it. Players never see it otherwise. Read-only: it changes nothing in the game.
 */
export class PerfPanel {
  readonly el: HTMLPreElement;
  open: boolean;
  /** Real frame times in ms, newest last (about two seconds). */
  private readonly times: number[] = [];
  private shownAt = 0;
  private readonly gpu: string;

  constructor(
    private readonly game: Game,
    private readonly view: GameView,
    private readonly assets: LoadedAssets,
    private readonly quality: QualityGuard,
    open: boolean,
  ) {
    this.el = document.createElement('pre');
    this.el.className = 'perf-panel';
    this.el.setAttribute('aria-hidden', 'true');
    document.body.append(this.el);
    this.gpu = view.gpu;
    this.open = open;
    this.el.hidden = !open;
  }

  toggle(): void {
    this.open = !this.open;
    this.el.hidden = !this.open;
    this.shownAt = 0;
  }

  /** After each render, with the real milliseconds since the last frame. */
  frame(ms: number, now: number): void {
    if (ms > 0) {
      this.times.push(ms);
      if (this.times.length > 120) this.times.shift();
    }
    if (!this.open || now - this.shownAt < 250) return;
    this.shownAt = now;
    this.el.textContent = this.text();
  }

  /** Average FPS over the kept frames. */
  get fps(): number {
    const sum = this.times.reduce((a, b) => a + b, 0);
    return sum > 0 ? (1000 * this.times.length) / sum : 0;
  }

  text(): string {
    const info = this.view.renderer.info;
    const avg = this.times.length ? this.times.reduce((a, b) => a + b, 0) / this.times.length : 0;
    const max = this.times.length ? Math.max(...this.times) : 0;
    const t = this.assets.timings;
    const glb = (['character', 'scene', 'props', 'companion', 'clothTexture'] as const)
      .filter((k) => t[k] !== undefined)
      .map((k) => `${k} ${t[k]}ms`)
      .join('  ');
    const loads = modelLoads();
    const failed = loads.filter((l) => l.state === 'failed').map((l) => l.file.replace('models/', ''));
    const slowest = loads.reduce<(typeof loads)[number] | undefined>((a, l) => (!a || l.ms > a.ms ? l : a), undefined);
    const p = this.game.state.player;
    const where = this.game.state.climb ? '梯' : p.onCloth ? '布' : p.grounded ? '地' : '空';
    const q = this.quality;
    const n = (x: number) => x.toLocaleString('en-US');
    return [
      `FPS ${this.fps.toFixed(1)}   幀 ${avg.toFixed(1)}ms（最長 ${max.toFixed(0)}ms）`,
      `draw calls ${n(info.render.calls)}   三角形 ${n(info.render.triangles)}`,
      `geometries ${n(info.memory.geometries)}   textures ${n(info.memory.textures)}   programs ${info.programs?.length ?? 0}`,
      `載入 總 ${t.total ?? '–'}ms（manifest ${t.manifest ?? '–'}ms）`,
      `  ${glb || '無 GLB'}`,
      `GLB ${loads.filter((l) => l.state === 'done').length}/${loads.length}   ${(loads.reduce((a, l) => a + l.bytes, 0) / 1e6).toFixed(1)}MB   最慢 ${slowest ? `${slowest.file.replace('models/', '')} ${slowest.ms}ms` : '–'}${failed.length ? `   失敗 ${failed.join('、')}` : ''}`,
      `關卡 ${this.game.level.id}`,
      `角色 x ${p.x.toFixed(2)}  y ${p.y.toFixed(2)}  vx ${p.vx.toFixed(2)}  ${where}`,
      `畫質 ${['完整', '無陰影', '無陰影＋1×'][q.step]}${q.reason ? `（${q.reason}）` : ''}  陰影 ${this.view.shadows ? '開' : '關'}  像素比 ${this.view.renderer.getPixelRatio()}`,
      `GPU ${this.gpu}`,
      '` 鍵開關此面板',
    ].join('\n');
  }
}
