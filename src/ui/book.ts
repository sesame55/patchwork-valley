import { ICONS } from './icons';
import { BOOK_BACK, PATCH_BOARD, YARN_FULL_LINE, YARN_PARTS, exploreItems, loadProgress, yarnComplete, yarnPieces } from '../game/progress';
import { LEVEL_ORDER, levelUrl } from '../level';
import type { LevelData, Resident } from '../level/types';
import { forTouch } from './touch';
import { CLOTH, FEAST_WORDS, LAMPS, PATCHES, cellOf, seenFeast } from '../game/festival';
import { LETTERS, delivered, holding } from '../game/letters';
import { BLANK, SLOTS, STRAY, STRAYS } from '../game/stray';
import type { QuestState } from '../game/progress';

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
  /** Set by main.ts: close the book and play the opening story cards. */
  onReplayStory?: () => void;
  /** Play the river film between 04 and 05 again (set once 04 is mended). */
  onReplayRiver?: () => void;
  /** Asked each time the book opens: how to see a side story's ending again, once it has been seen (H01 §18.64, §18.67). */
  lanterns?: () => (() => void) | undefined;
  feast?: () => (() => void) | undefined;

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
    const progress = loadProgress();
    const found = new Set(progress.found);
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
    head.append(h);
    // H01 §17.6: the opening cards can be read again from here.
    const again = document.createElement('div');
    again.className = 'replay';
    const offer = (label: string, play: () => void) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', play);
      again.append(b);
    };
    if (this.onReplayStory) offer('重看開場', this.onReplayStory);
    if (this.onReplayRiver) offer('重看渡河', this.onReplayRiver);
    const lanterns = this.lanterns?.();
    if (lanterns) offer('重看放河燈', lanterns);
    head.append(again, close);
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
    const people = LEVEL_ORDER.flatMap((L) => (L.residents ?? []).map((r) => ({ r, L })));
    if (people.length) {
      const done = people.filter(({ r }) => progress.quests[r.id] === (r.quest ? 'done' : 'met')).length;
      addFilter(`居民 ${done}/${people.length}`, this.residentsPage(people, progress.quests, found));
    }
    const bag = { quests: progress.quests, hasFound: (id: string) => found.has(id) };
    if (LETTERS.some((l) => holding(bag, l) || delivered(bag, l)))
      addFilter(`信件 ${LETTERS.filter((l) => delivered(bag, l)).length}/${LETTERS.length}`, this.lettersPage(bag, people));
    this.root.replaceChildren(card);
    close.focus();
  }

  /**
   * 線團鼠的線 (H01 §15.5): one piece of the story per level, in order, shown once that level's
   * 線團鼠 is befriended. Not counted in the book's total (the befriending already is, under ✦).
   *
   * Laid out as the thread itself: the yarn ball (growing with the pieces, as on the mouse's back)
   * beside one red thread running down through the eight station badges. A stretch is red and solid
   * once the pieces at both its ends are found, a beige dashed seam otherwise; each row carries its
   * piece of the story, or where to look. Rows open their level, like the other pages.
   */
  private yarnStory(found: Set<string>): HTMLElement {
    const pieces = yarnPieces(found);
    const has = new Set(pieces.map((x) => x.part));
    const full = yarnComplete(found);
    const sec = document.createElement('section');
    sec.className = 'yarn-page';

    const side = document.createElement('div');
    side.className = 'yarn-side';
    const ball = document.createElement('div');
    ball.className = 'yarn-ball';
    // Same growth as the mouse's yarn (critter.ts yarnScale: 0.8 + 0.1 per piece), as a size.
    ball.style.setProperty('--size', `${Math.round(64 * (0.8 + 0.1 * pieces.length))}px`);
    const count = document.createElement('b');
    count.textContent = `${pieces.length} / ${YARN_PARTS}`;
    const note = document.createElement('p');
    note.className = 'book-note';
    note.textContent = full
      ? YARN_FULL_LINE
      : '每一站摸摸線團鼠，就會捲回一段線。八段連起來是一個小故事。';
    side.append(ball, count, note);

    const list = document.createElement('ol');
    list.className = 'yarn-thread' + (full ? ' full' : '');
    for (let part = 1; part <= YARN_PARTS; part++) {
      const L = LEVEL_ORDER[part - 1];
      const piece = pieces.find((x) => x.part === part);
      const li = document.createElement('li');
      li.className = (piece ? 'found' : 'missing') + (has.has(part) && has.has(part + 1) ? ' linked' : '');
      const row = document.createElement(L ? 'button' : 'div');
      row.className = 'yarn-row';
      if (L) {
        const badge = document.createElement('img');
        badge.alt = '';
        badge.src = import.meta.env.BASE_URL + 'assets/stations/' + ICONS[part - 1];
        row.append(badge);
        row.title = L === this.current ? '就在這一關' : `前往 ${L.name}`;
        row.addEventListener('click', () => {
          if (L === this.current) this.toggle(false);
          else location.assign(levelUrl(L, location.search));
        });
      }
      const text = document.createElement('span');
      const head = document.createElement('b');
      head.textContent = `第 ${part} 段　${L?.name ?? ''}${L === this.current ? '（這一關）' : ''}`;
      const line = document.createElement('span');
      line.textContent = piece ? piece.line : `還沒找到。到${L?.name ?? '這一站'}找找背著線團的小鼠。`;
      text.append(head, line);
      row.append(text);
      li.append(row);
      list.append(li);
    }
    sec.append(side, list);
    return sec;
  }

  /**
   * 居民與委託 (H01 §17.7, §18.11): one card per resident. Not met yet: only the station and a
   * silhouette name; met: the errand and whether its item is found; done: their thanks. Not counted
   * in the book's total; nothing here is needed to finish a level.
   */
  private residentsPage(
    people: { r: Resident; L: LevelData }[],
    quests: Record<string, QuestState>,
    found: Set<string>,
  ): HTMLElement {
    const sec = document.createElement('section');
    sec.className = 'resident-page';
    const t = document.createElement('h3');
    t.textContent = '居民與委託';
    const note = document.createElement('p');
    note.className = 'book-note';
    note.textContent = '路上遇到的人。聊天和委託都是可選的：幫忙找到東西後回去說一聲，東西仍然留在你身上。';
    const grid = document.createElement('div');
    grid.className = 'book-grid';
    for (const { r, L } of people) {
      const q = quests[r.id];
      const e: Entry = { id: r.id, name: q ? r.name : '還沒見過的人', level: L, text: '' };
      const cell = this.cell(e, !!q);
      const status = document.createElement('span');
      status.className = 'book-line';
      const item = r.quest?.itemName ?? '';
      status.textContent = !q
        ? `到${L.name}走走，會遇到住在那裡的人。`
        : !r.quest
          ? `「${r.lines.first}」`
        : q === 'done'
          ? `✓ 委託完成：${item}。「${r.lines.thanks}」`
          : found.has(r.quest.wants)
            ? `委託：${item}。已經找到了，回去告訴${r.name}。`
            : `委託：找${item}。「${r.lines.waiting ?? r.lines.first}」`;
      cell.append(status);
      cell.classList.toggle('done', q === (r.quest ? 'done' : 'met'));
      grid.append(cell);
    }
    if (seenFeast({ quests })) sec.append(this.quiltCard(quests));
    sec.append(t, note, grid);
    return sec;
  }

  /** 廣場縫補節 (H01 §18.67): the finished quilt as it hangs in the plaza, its five lanterns, and the feast again. */
  private quiltCard(quests: Record<string, QuestState>): HTMLElement {
    const box = document.createElement('div');
    box.className = 'quilt-card';
    const picture = document.createElement('div');
    picture.className = 'quilt-picture';
    picture.setAttribute('role', 'img');
    const lit = LAMPS.filter((l) => quests[l.quest] === 'done');
    picture.setAttribute('aria-label', `八塊布縫成的大被，五盞燈籠亮了 ${lit.length} 盞`);
    const lamps = document.createElement('div');
    lamps.className = 'quilt-lamps';
    for (const l of LAMPS) {
      const i = document.createElement('i');
      i.className = lit.includes(l) ? 'lit' : '';
      i.title = lit.includes(l) ? l.name : '還沒亮';
      lamps.append(i);
    }
    const cloth = document.createElement('div');
    cloth.className = 'quilt-cloth';
    for (const n of PATCHES) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = import.meta.env.BASE_URL + 'assets/stations/' + ICONS[n - 1];
      const { col, row } = cellOf(n);
      const patch = document.createElement('span');
      patch.style.gridArea = `${2 - row} / ${col + 1}`;
      patch.style.background = CLOTH[n][0];
      patch.append(img);
      cloth.append(patch);
    }
    picture.append(lamps, cloth);
    const side = document.createElement('div');
    const t = document.createElement('h3');
    t.textContent = '廣場縫補節';
    const words = document.createElement('p');
    words.textContent = FEAST_WORDS;
    const note = document.createElement('p');
    note.className = 'book-note';
    note.textContent = lit.length === LAMPS.length ? '五盞燈籠都亮了。' : `燈籠亮了 ${lit.length} / ${LAMPS.length} 盞。做完委託、送到信，再回大被前就會亮。`;
    side.append(t, words, note);
    const play = this.feast?.();
    if (play) {
      const b = document.createElement('button');
      b.textContent = '重看縫補節';
      b.addEventListener('click', play);
      side.append(b);
    }
    box.append(picture, side);
    return box;
  }

  /** 郵差的三封信 (H01 §18.41): the envelope as it looks; what it said, and to whom, once delivered. */
  private lettersPage(bag: Parameters<typeof holding>[0], people: { r: Resident; L: LevelData }[]): HTMLElement {
    const sec = document.createElement('section');
    const t = document.createElement('h3');
    t.textContent = '郵差的三封信';
    const note = document.createElement('p');
    note.className = 'book-note';
    note.textContent = forTouch('走近居民，按 Tab 挑一封信，再按 F 交給對方。給錯了沒關係，對方會說說看到什麼。');
    const grid = document.createElement('div');
    grid.className = 'book-grid';
    for (const l of LETTERS) {
      const done = delivered(bag, l);
      const to = done ? people.find(({ r }) => r.id === l.to) : undefined;
      const known = done || holding(bag, l);
      const cell = this.cell({ id: l.id, name: l.name, level: to?.L, text: l.look }, known);
      if (!to) cell.querySelector('.book-where')!.textContent = known ? '在你的布袋裡' : '還沒拿到';
      if (done) {
        const line = document.createElement('span');
        line.className = 'book-line';
        line.textContent = `✓ 交給了${to?.r.name}。${l.id === 'letter-home' ? l.content : `「${l.content}」`}`;
        cell.append(line);
      }
      cell.classList.toggle('done', done);
      grid.append(cell);
    }
    sec.append(t, note, grid);
    if (bag.quests[STRAY]) this.strayPage(sec, bag.quests);
    return sec;
  }

  /** 沒有地址的信 (H01 §18.62): what the envelopes look like, and where each of them went. */
  private strayPage(sec: HTMLElement, quests: Record<string, string>): void {
    const t = document.createElement('h3');
    t.textContent = '沒有地址的信';
    const note = document.createElement('p');
    note.className = 'book-note';
    note.textContent = '替倒掛郵差代班。有名字的放進分信間的信格，沒有地址的放進河裡。';
    const grid = document.createElement('div');
    grid.className = 'book-grid';
    for (const l of STRAYS) {
      const q = quests[l.id];
      const slot = q === 'done' ? SLOTS.find((s) => s.id === l.slot) : undefined;
      const cell = this.cell({ id: l.id, name: l.name, level: LEVEL_ORDER[(slot?.station ?? (quests[STRAY] === 'done' ? 5 : 7)) - 1], text: l.look + (q === 'done' && l.river ? `放下時：${l.river}` : '') }, !!q);
      cell.querySelector('.book-where')!.textContent =
        q === 'done' ? (slot ? `✓ 放進了「${slot.name}」的信格` : '✓ 放進了河裡') : !q ? '還在郵袋裡' : quests[STRAY] === 'done' ? '摺成了一艘小船' : '在你的布袋裡';
      cell.classList.toggle('done', q === 'done');
      grid.append(cell);
    }
    if (quests[BLANK]) {
      const done = quests[BLANK] === 'done';
      const cell = this.cell({ id: BLANK, name: '一張白紙', level: LEVEL_ORDER[4], text: '上面什麼都沒寫。' }, true);
      cell.querySelector('.book-where')!.textContent = done ? '✓ 放進了河裡' : '摺成了一艘小船';
      cell.classList.toggle('done', done);
      grid.append(cell);
    }
    sec.append(t, note, grid);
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

