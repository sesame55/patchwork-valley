import { H, ICONS, NODES, W, segment, svg } from './city';
import { BOOK_BACK, PATCH_BOARD, YARN_PARTS, exploreItems, loadProgress, yarnPieces } from '../game/progress';
import { LEVEL_ORDER, levelUrl } from '../level';
import type { LevelData } from '../level/types';

/**
 * 收集冊 (H01 §12): every collectible of the game in one place — the chapter 1 patch board,
 * the chapter 2 cloth book (back side) and each level's ✦ exploration finds. Found entries show
 * the line that came with them; missing ones show ？？？ and where to look. Clicking an entry opens
 * that level. Opened from the header button or B; Esc / B / the backdrop closes it.
 */

interface Entry {
  id: string;
  name: string;
  level?: LevelData;
  /** The line shown once found. */
  text: string;
}

/** Which level gives a found id, and the line that comes with it. */
function sourceOf(id: string): { level: LevelData; text: string } | undefined {
  for (const L of LEVEL_ORDER) {
    if (L.critter?.id === id) return { level: L, text: L.critter.doneText };
    const t = L.toggles?.find((t) => t.collect === id);
    if (t) return { level: L, text: t.doneText };
    // Level 7's postmark comes from the sorting disc's upper loop, not a toggle.
    if (L.sorter?.collect === id) return { level: L, text: '在倒掛郵局把布籃送上上層出口，繞一圈回來時籃邊多了一枚郵戳。' };
    // Level 2's sample is not a toggle (it hangs under the slack bridge).
    if (id === 'shop-sample' && L.sample) return { level: L, text: '在補丁工坊鬆垂的布橋凹處，取下一塊補丁樣片。' };
  }
  return undefined;
}

const entry = (id: string, name: string): Entry => {
  const src = sourceOf(id);
  return { id, name, level: src?.level, text: src?.text ?? '' };
};

export class Book {
  private readonly root: HTMLElement;
  open = false;

  constructor(private readonly current: LevelData) {
    this.root = document.createElement('div');
    this.root.className = 'book';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '收集冊');
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.toggle(false);
    });
    document.body.append(this.root);
  }

  toggle(open = !this.open): void {
    this.open = open;
    this.root.hidden = !open;
    if (open) this.render();
  }

  private render(): void {
    const found = new Set(loadProgress().found);
    const sections: { title: string; note: string; entries: Entry[] }[] = [
      {
        title: '首章補丁板',
        note: '第二到四關各一塊，集齊會縫在廣場站牌上。',
        entries: PATCH_BOARD.map((c) => entry(c.id, c.name)),
      },
      {
        title: '回家路布冊（背面）',
        note: '第二章每一站一枚拓印。',
        entries: BOOK_BACK.map((c) => entry(c.id, c.name)),
      },
      {
        title: '✦ 探索',
        note: '各關藏起來的角落與小動物。',
        entries: LEVEL_ORDER.flatMap((L) => exploreItems(L).map((i) => ({ ...entry(i.id, i.name), level: L }))),
      },
    ];
    const all = sections.flatMap((s) => s.entries);
    const total = all.filter((e) => found.has(e.id)).length;

    const card = document.createElement('div');
    card.className = 'book-card';
    const head = document.createElement('div');
    head.className = 'book-head';
    const h = document.createElement('h2');
    h.textContent = `收集冊　${total} / ${all.length}`;
    const close = document.createElement('button');
    close.innerHTML = '關閉 <kbd>B</kbd>';
    close.addEventListener('click', () => this.toggle(false));
    head.append(h, close);
    card.append(head);

    const filters = document.createElement('div');
    filters.className = 'book-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', '收集類別');
    card.append(filters);
    const addFilter = (label: string, sec: HTMLElement, selected = false) => {
      const filter = document.createElement('button');
      filter.textContent = label;
      filter.setAttribute('aria-pressed', String(selected));
      filter.addEventListener('click', () => {
        for (const el of card.querySelectorAll('section')) el.hidden = el !== sec;
        for (const el of filters.querySelectorAll('button')) el.setAttribute('aria-pressed', String(el === filter));
        card.scrollTop = 0;
      });
      filters.append(filter);
      sec.hidden = !selected;
      card.append(sec);
    };
    for (const [i, s] of sections.entries()) {
      const sec = document.createElement('section');
      const t = document.createElement('h3');
      t.textContent = `${s.title}　${s.entries.filter((e) => found.has(e.id)).length} / ${s.entries.length}`;
      const note = document.createElement('p');
      note.className = 'book-note';
      note.textContent = s.note;
      const grid = document.createElement('div');
      grid.className = 'book-grid';
      for (const e of s.entries) grid.append(this.cell(e, found.has(e.id)));
      sec.append(t, note, grid);
      const count = s.entries.filter(e => found.has(e.id)).length;
      addFilter(`${['補丁', '拓印', '探索'][i]} ${count}/${s.entries.length}`, sec, i === 0);
    }
    addFilter(`線團鼠 ${yarnPieces(found).length}/${YARN_PARTS}`, this.yarnStory(found));
    this.root.replaceChildren(card);
    close.focus();
  }

  /**
   * 線團鼠的線 (H01 §15.5): one piece of the story per level, in order, shown once that level's
   * 線團鼠 is befriended. Not counted in the book's total (the befriending already is, under ✦).
   */
  private yarnStory(found: Set<string>): HTMLElement {
    const pieces = yarnPieces(found);
    const sec = document.createElement('section');
    const t = document.createElement('h3');
    t.textContent = `線團鼠的線　${pieces.length} / ${YARN_PARTS}`;
    const note = document.createElement('p');
    note.className = 'book-note';
    note.textContent = '每一站摸摸線團鼠，就會捲回一段線。八段連起來是一個小故事。';
    const list = document.createElement('ol');
    list.className = 'book-story';
    for (let part = 1; part <= YARN_PARTS; part++) {
      const li = document.createElement('li');
      const piece = pieces.find((x) => x.part === part);
      li.textContent = piece ? piece.line : '……';
      if (piece) li.title = piece.level.name;
      else li.className = 'missing';
      list.append(li);
    }
    sec.append(t, note, this.yarnMap(pieces.map((x) => x.part)), list);
    return sec;
  }

  /**
   * 線團鼠地圖: the city map with the yarn's way through it. Each station shows its piece (a red
   * numbered yarn ball once wound back, a dashed ring while missing); a stretch between two
   * stations turns red once both pieces are found, and all eight close the loop back to 01.
   * Station i holds piece i + 1 (H01 §15.5: one piece per level, in level order).
   */
  private yarnMap(parts: number[]): HTMLElement {
    const has = new Set(parts);
    const box = document.createElement('div');
    box.className = 'yarn-map';
    const art = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
    art.setAttribute('aria-label', `線團鼠地圖：找回 ${has.size} / ${YARN_PARTS} 段線`);
    art.append(svg('image', { href: `${import.meta.env.BASE_URL}city.png`, x: 0, y: 0, width: W, height: H, opacity: 0.55 }));
    const all = has.size >= YARN_PARTS;
    // The last stretch (08 → 01) only once the ball is full: the route becomes a loop.
    const stretches = NODES.length - (all ? 0 : 1);
    for (let i = 0; i < stretches; i++) {
      const a = i + 1;
      const b = i + 2 > NODES.length ? 1 : i + 2;
      const done = has.has(a) && has.has(b);
      art.append(
        svg('polyline', {
          points: segment(i).map(([x, y]) => `${x},${y}`).join(' '),
          fill: 'none',
          stroke: done ? '#c0392b' : '#efe1c2',
          'stroke-width': done ? 14 : 7,
          'stroke-dasharray': done ? 'none' : '22 18',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          opacity: done ? 1 : 0.7,
        }),
      );
    }
    NODES.forEach(([x, y], i) => {
      const part = i + 1;
      const got = has.has(part);
      const g = svg('g', {});
      const title = svg('title', {});
      title.textContent = `${LEVEL_ORDER[i]?.name ?? ''}：第 ${part} 段${got ? '' : '（還沒找到）'}`;
      g.append(title);
      if (got) {
        g.append(svg('circle', { cx: x, cy: y, r: 46, fill: '#b5452f', stroke: '#fff1d0', 'stroke-width': 6 }));
        // A few wound strands across the ball.
        for (const d of [-18, 0, 18])
          g.append(svg('path', { d: `M${x - 38},${y + d} Q${x},${y + d - 22} ${x + 38},${y + d}`, fill: 'none', stroke: '#e0705a', 'stroke-width': 4 }));
      } else {
        g.append(svg('circle', { cx: x, cy: y, r: 40, fill: '#1d2440', stroke: '#efe1c2', 'stroke-width': 5, 'stroke-dasharray': '12 9', opacity: 0.85 }));
      }
      const n = svg('text', {
        x, y: y + 15, 'text-anchor': 'middle', 'font-size': 42, 'font-weight': 700,
        fill: got ? '#fff7e6' : '#efe1c2',
      });
      n.textContent = String(part);
      g.append(n);
      art.append(g);
    });
    const caption = document.createElement('p');
    caption.className = 'yarn-map-note';
    caption.textContent = all
      ? '八段線都找回來了：從舊被單谷出發，繞過整座城，又回到了舊被單谷。'
      : '紅色線團是找回的段落；相鄰兩站都找到，中間的路就會接上紅線。';
    box.append(art, caption);
    return box;
  }

  private cell(e: Entry, has: boolean): HTMLElement {
    const cell = document.createElement(e.level ? 'button' : 'div');
    cell.className = has ? 'book-cell found' : 'book-cell';
    const name = document.createElement('b');
    name.textContent = has ? e.name : '尚未找到';
    if (e.level) {
      const badge = document.createElement('img');
      badge.alt = '';
      badge.src = import.meta.env.BASE_URL + 'assets/stations/' + ICONS[LEVEL_ORDER.indexOf(e.level)];
      cell.append(badge);
    }
    const where = document.createElement('span');
    where.className = 'book-where';
    where.textContent = e.level ? `${e.level.name}${e.level === this.current ? '（這一關）' : ''}` : '這一站還沒開放';
    cell.append(name, where);
    if (has && e.text) {
      const line = document.createElement('span');
      line.className = 'book-line';
      line.textContent = e.text;
      cell.append(line);
    }
    if (e.level) {
      const L = e.level;
      cell.title = L === this.current ? '就在這一關' : `前往 ${L.name}`;
      cell.addEventListener('click', () => {
        if (L === this.current) this.toggle(false);
        else location.assign(levelUrl(L, location.search));
      });
    }
    return cell;
  }
}

