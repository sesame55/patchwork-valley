import { SEAM_KEY } from './seam';
import { loadedShare, modelLoads } from '../render/models';

/** Longest wait for the optional models once the level itself is ready; later ones appear on arrival. */
export const EXTRA_WAIT_MS = 8000;
const SLOW_MS = 12000;

/**
 * The loading cloth over the scene (H01 §18.32). Its markup is in index.html, so it shows before the
 * script does; it carries the same cloth as the door veil, so changing levels reads as one curtain.
 */
export class LoadingScreen {
  private readonly el = document.getElementById('loading')!;
  private readonly text = document.getElementById('loading-text')!;
  private readonly bar = document.getElementById('loading-bar')!;
  private readonly since = performance.now();
  private readonly timer: number;
  private shown = 0;

  constructor(title: string) {
    try {
      sessionStorage.removeItem(SEAM_KEY); // used once (index.html has put it on the cloth)
    } catch {
      // no storage
    }
    document.getElementById('loading-title')!.textContent = title;
    this.timer = window.setInterval(() => this.tick(), 100);
  }

  private tick(): void {
    // Never backwards: a file's real size is only known once its download starts.
    this.shown = Math.max(this.shown, loadedShare(modelLoads()));
    const pct = Math.round(this.shown * 100);
    this.el.style.setProperty('--done', `${pct}%`);
    this.bar.setAttribute('aria-valuenow', String(pct));
    const slow = performance.now() - this.since > SLOW_MS;
    this.el.classList.toggle('slow', slow);
    const text = slow ? '網路比較慢，還在把布面搬過來…' : '正在鋪開布面…';
    if (this.text.textContent !== text) this.text.textContent = text;
  }

  /** The cloth came along from the last station (src/ui/seam.ts). */
  get slides(): boolean {
    return this.el.classList.contains('seam-on');
  }

  /** The page has its own text now: let go of the last page's layout, still under the cloth. */
  settle(): void {
    this.el.closest<HTMLElement>('.stage')?.removeAttribute('style');
  }

  /** The level is on screen: lift the cloth. */
  done(): void {
    window.clearInterval(this.timer);
    this.settle();
    document.body.classList.remove('loading');
    document.body.classList.remove('seam-load');
    // Walked in through a door: the cloth slides off behind you; otherwise it lifts.
    const seam = this.slides;
    this.el.style.setProperty('--done', '100%');
    this.el.classList.add(seam ? 'seam-out' : 'lift');
    window.setTimeout(() => {
      // Not if the player has already walked on and pulled it over again.
      if (!this.el.classList.contains('seam-in')) this.el.hidden = true;
    }, seam ? 700 : 350);
  }

  /** Starting the level broke: say so and offer a reload instead of waiting forever. */
  fail(): void {
    window.clearInterval(this.timer);
    this.settle();
    this.el.classList.remove('seam-on');
    this.text.textContent = '這一站沒能打開。請重新整理再試一次。';
    this.bar.hidden = true;
    const again = document.createElement('button');
    again.textContent = '重新整理';
    again.addEventListener('click', () => location.reload());
    this.text.after(again);
  }
}

/** Resolves when `work` does, or after `ms`. */
export function atMost(work: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    void work.finally(() => (clearTimeout(t), resolve()));
  });
}
