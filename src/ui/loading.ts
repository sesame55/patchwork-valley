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
    document.getElementById('loading-title')!.textContent = title;
    this.timer = window.setInterval(() => this.tick(), 100);
  }

  private tick(): void {
    // Never backwards: a file's real size is only known once its download starts.
    this.shown = Math.max(this.shown, loadedShare(modelLoads()));
    const pct = Math.round(this.shown * 100);
    this.bar.style.setProperty('--done', `${pct}%`);
    this.bar.setAttribute('aria-valuenow', String(pct));
    const slow = performance.now() - this.since > SLOW_MS;
    const text = slow ? '網路比較慢，還在把布面搬過來…' : '正在鋪開布面…';
    if (this.text.textContent !== text) this.text.textContent = text;
  }

  /** The level is on screen: lift the cloth. */
  done(): void {
    window.clearInterval(this.timer);
    document.body.classList.remove('loading');
    this.el.classList.add('lift');
    window.setTimeout(() => (this.el.hidden = true), 350);
  }

  /** Starting the level broke: say so and offer a reload instead of waiting forever. */
  fail(): void {
    window.clearInterval(this.timer);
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
