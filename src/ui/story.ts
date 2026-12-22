/**
 * Opening story cards (H01 §17.6, §18.12): three cloth cards before the first walk in 01. Click,
 * Enter, Space or → turns the page; Esc skips. Seen once is recorded by the caller (main.ts), and
 * the book can replay them. Uses only what the game already has: the cloth texture, the station
 * badges and the thread logo. Codex's illustrations can replace `art` later.
 */
export const STORY_CARDS: { text: string; art: string; alt: string }[] = [
  { text: '我住在一張舊被單上。每戶人家，都縫過這條路。', art: 'assets/stations/01-bridge.webp', alt: '舊被單谷的布橋布章' },
  { text: '師傅出門補橋那天，把最後一卷紅線繞在我身上。', art: 'assets/thread-logo.svg', alt: '一卷紅線' },
  { text: '窗裡的燈還沒亮。我想沿著他的針腳，去找他。', art: 'assets/stations/08-window.webp', alt: '歪窗布章' },
];

/** Seen-once id in progress.seen. */
export const STORY_SEEN = 'story-cards';

/**
 * H01 §17.6: the cards play by themselves only on a true first entry: the home page (01 without
 * ?level), a save that has never opened, finished or seen anything, not arriving through a door,
 * the next-level button or 重新挑戰, and storage that keeps the "seen" mark (else they would replay
 * on every visit). Picking any level directly never shows them; the book replays them.
 */
export function storyOnEntry(o: {
  levelParam: boolean;
  firstLevel: boolean;
  arrival: boolean;
  entering: boolean;
  retry: boolean;
  storage: boolean;
  save: { seen: string[]; lastViewed: string | null; levels: string[] };
}): boolean {
  return (
    !o.levelParam &&
    o.firstLevel &&
    !o.arrival &&
    !o.entering &&
    !o.retry &&
    o.storage &&
    !o.save.seen.includes(STORY_SEEN) &&
    o.save.lastViewed === null &&
    o.save.levels.length === 0
  );
}

export class StoryCards {
  readonly root: HTMLElement;
  open = false;
  private page = 0;
  private done?: () => void;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'story';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '開場故事');
    // A click anywhere turns the page (the skip button stops it from doing so).
    this.root.addEventListener('click', () => this.next());
    document.body.append(this.root);
  }

  /** Show from the first card; `then` runs once when they close (finished or skipped). */
  show(then?: () => void): void {
    this.open = true;
    this.page = 0;
    this.done = then;
    this.root.hidden = false;
    this.render();
  }

  next(): void {
    if (!this.open) return;
    if (this.page >= STORY_CARDS.length - 1) this.close();
    else {
      this.page++;
      this.render();
    }
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    const then = this.done;
    this.done = undefined;
    then?.();
  }

  /** Keys while open: Esc skips; Enter, Space, → turn the page; everything else is swallowed. */
  key(e: KeyboardEvent): void {
    e.preventDefault();
    if (e.repeat) return;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') this.next();
  }

  private render(): void {
    const c = STORY_CARDS[this.page];
    const last = this.page === STORY_CARDS.length - 1;
    const card = document.createElement('div');
    card.className = 'story-card';
    const img = document.createElement('img');
    img.src = import.meta.env.BASE_URL + c.art;
    img.alt = c.alt;
    const text = document.createElement('p');
    text.className = 'story-text';
    text.textContent = c.text;
    const dots = document.createElement('div');
    dots.className = 'story-dots';
    dots.setAttribute('aria-label', `第 ${this.page + 1} 張，共 ${STORY_CARDS.length} 張`);
    for (let i = 0; i < STORY_CARDS.length; i++) {
      const d = document.createElement('span');
      if (i === this.page) d.className = 'on';
      dots.append(d);
    }
    const bar = document.createElement('div');
    bar.className = 'story-bar';
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.innerHTML = '略過 <kbd>Esc</kbd>';
    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'primary';
    go.textContent = last ? '出發' : '下一張 →';
    const hint = document.createElement('span');
    hint.className = 'story-hint';
    hint.textContent = '點一下翻頁';
    bar.append(skip, hint, go);
    card.append(img, text, dots, bar);
    this.root.replaceChildren(card);
    go.focus();
  }
}
