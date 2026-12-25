import { cityFaces } from './cityFaces';
import { allStationsDone, exploreItems, loadProgress } from '../game/progress';
import { festivalWaiting } from '../game/festival';
import { riverWaiting } from '../game/river';
import { STRAY, held, strayWaiting } from '../game/stray';
import { ICONS } from './icons';
import { CARRIER, basketWaiting, heldLetters } from '../game/letters';
import { routeTo, type Route } from '../game/route';
import { cityLights, stationLights } from '../game/lights';
import { drawLights } from './cityLights';
import { LEVEL_ORDER, levelUrl } from '../level';
import type { LevelData } from '../level/types';

/**
 * 拼布城市地圖 (H01 §15.11 D): the eight stations on Codex's base map (public/city.webp,
 * 1536 × 1024) with the route drawn over it as SVG. Upper row 01–04 (the sheet's front),
 * lower row 05–08 (the lining), joined along the river on the right (X 1490).
 *
 * Completed segments are solid red, the rest beige dashes. A segment counts as done when the
 * level it leaves is finished. Reading only: opening the map never records progress, so picking
 * a level directly does not tick off the ones before it.
 * Stations whose levels don't exist yet are named (FUTURE, by station index) but not clickable.
 * Opened from the header button, the win card or M (mutually exclusive with the book; main.ts pauses
 * the game). 「前往下一關」 opens it as a transition (travel): the segment to the next station is
 * stitched red in about 1.5 s, then the next level loads. Any key or click skips.
 *
 * Station icons (H01 §15.11 G): Codex's embroidered badges (public/assets/stations/, 384 × 384
 * transparent WebP) replace the dots once loaded; if one fails to load its dot stays. Names, numbers,
 * ✓ and ✦ stay in the HTML buttons.
 */

const W = 1536;
const H = 1024;
/** Route nodes 01–08 in base-map pixels. */
const NODES: [number, number][] = [
  [230, 474], [586, 474], [944, 474], [1302, 474],
  [1302, 919], [944, 919], [586, 919], [230, 919],
];
/** Station labels sit this far above their node. */
const LABEL_UP = 36;
/** 04→05 turns along the right edge instead of crossing the boat. */
const RIVER_X = 1490;
/** 08→01 (once level 8 is finished: the route closes into a loop) runs up the left edge. */
const LOOP_X = 52;
/** Names of stations whose levels are not built yet (H01 §15.1). */
const FUTURE: Record<number, string> = {};
/** Badge centre sits this far below its node; edge length, larger for the current station. */
const ICON_DOWN = 9;
const ICON_SIZE = 72;
const ICON_HERE = 88;

/** Travel transition: stitching time, then a short hold on the finished segment. */
const TRAVEL_MS = 1500;
const TRAVEL_HOLD_MS = 250;

/** A walk picked on the map (H01 §18.45): so long per stretch, never longer than WALK_MAX. */
const walkMs = (steps: number) => Math.min(1400, 400 + 170 * steps);
const WALK_HOLD_MS = 180;

const SVG = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/** Points of the segment from station i to station i + 1. */
function segment(i: number): [number, number][] {
  const a = NODES[i];
  const b = NODES[i + 1];
  if (i === 3) return [a, [RIVER_X, a[1]], [RIVER_X, b[1]], b];
  if (i === NODES.length - 1) {
    const first = NODES[0];
    return [a, [LOOP_X, a[1]], [LOOP_X, first[1]], first];
  }
  return [a, b];
}

/**
 * Title while 08 → 01 stitches on (H01 §17.5 #3). Only a city with every station mended is “one loop”;
 * finishing 08 alone (levels can be picked directly) closes just that stretch, the gaps stay dashed.
 */
export function loopTitle(finished: Iterable<string>): string {
  const first = LEVEL_ORDER[0];
  const done = new Set(finished);
  if (allStationsDone(done)) return `縫線繞回　01 ${first.name}：整座城連成一圈了`;
  const left = LEVEL_ORDER.filter((L) => !done.has(L.id)).length;
  return `縫線從 08 接回　01 ${first.name}：還有 ${left} 站的路沒修通`;
}

export class CityMap {
  private readonly root: HTMLElement;
  open = false;
  /** Travel transition: index of the segment being stitched, or −1. */
  private disposeFaces?: () => void;
  private travelling = -1;
  /** A walk to a station picked on the map, while the thread runs along the road. */
  private walking?: { route: Route; to: LevelData };
  /** Letters still in 07's basket, or its postman asleep over two sacks of them: its station carries a ✉. */
  /** Paper boats to set down at the ferry (H01 §18.63). */
  private boats = false;
  /** The great quilt at the plaza is still to be sewn (H01 §18.65). */
  private sewing = false;
  private basket = false;
  /** Set by main.ts: a walk begins (get ready to leave), and it is over (leave). */
  onWalk?: (to: LevelData, route: Route) => void;
  onArrive?: (to: LevelData, route: Route) => void;

  constructor(private readonly current: LevelData) {
    this.root = document.createElement('div');
    this.root.className = 'city';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '拼布城市地圖');
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.toggle(false);
    });
    this.root.addEventListener('keydown', (e) => this.arrowKeys(e));
    document.body.append(this.root);
  }

  toggle(open = !this.open): void {
    this.disposeFaces?.();
    this.disposeFaces = undefined;
    this.open = open;
    this.root.hidden = !open;
    if (open) this.render();
  }

  /**
   * Win card → next level: show the map with the segment to `next` stitching on, then `go`.
   * Only between neighbouring stations; anything else goes straight away.
   */
  travel(next: LevelData, go: () => void): void {
    const from = LEVEL_ORDER.indexOf(this.current);
    if (from < 0 || LEVEL_ORDER.indexOf(next) !== from + 1 || from >= NODES.length - 1) {
      go();
      return;
    }
    this.stitch(from, go);
  }

  /** Level 8 ending: the last segment (08 → 01) stitches on and the map closes by itself. */
  closeLoop(): void {
    this.stitch(NODES.length - 1, () => this.toggle(false));
  }

  /** Walk to a station along the mended road; a station the road does not reach yet opens straight away. */
  private pick(to: LevelData): void {
    const finished = new Set(loadProgress().levels);
    const route = routeTo(LEVEL_ORDER.indexOf(this.current), LEVEL_ORDER.indexOf(to), finished);
    if (!route || !this.onArrive) {
      location.assign(levelUrl(to, location.search));
      return;
    }
    this.walking = { route, to };
    this.onWalk?.(to, route);
    this.show(walkMs(route.steps.length) + WALK_HOLD_MS, () => {
      this.toggle(false);
      this.onArrive?.(to, route);
    });
  }

  /** Show the map with segment i stitching on; `then` after it (or at once on a key or click). */
  private stitch(i: number, then: () => void): void {
    this.travelling = i;
    this.show(TRAVEL_MS + TRAVEL_HOLD_MS, then);
  }

  /** The map as a passage: up for `ms`, or until a key or click. */
  private show(ms: number, then: () => void): void {
    this.toggle(true);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', skip, true);
      this.root.removeEventListener('pointerdown', finish);
      this.travelling = -1;
      this.walking = undefined;
      then();
    };
    // Captured before main.ts's handlers, so the key only skips.
    const skip = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    window.addEventListener('keydown', skip, true);
    this.root.addEventListener('pointerdown', finish);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(finish, reduced ? TRAVEL_HOLD_MS * 2 : ms);
  }

  private render(): void {
    const progress = loadProgress();
    const finished = new Set(progress.levels);
    const found = new Set(progress.found);

    const source = { finished, quests: progress.quests };
    const lights = LEVEL_ORDER.map((L) => stationLights(L, source));
    const { lit, total } = cityLights(source);

    const card = document.createElement('div');
    card.className = 'city-card';
    const head = document.createElement('div');
    head.className = 'city-head';
    const h = document.createElement('h2');
    const toIndex = (this.travelling + 1) % NODES.length;
    const travelTo = this.travelling >= 0 ? LEVEL_ORDER[toIndex] : this.walking?.to;
    h.textContent = this.walking
      ? `沿著修好的路${LEVEL_ORDER.indexOf(this.walking.to) < LEVEL_ORDER.indexOf(this.current) ? '回到' : '前往'}　${String(LEVEL_ORDER.indexOf(this.walking.to) + 1).padStart(2, '0')} ${this.walking.to.name}`
      : travelTo
      ? toIndex === 0
        ? loopTitle(finished)
        : `沿著縫線前往　${String(toIndex + 1).padStart(2, '0')} ${travelTo.name}`
      : `拼布城市　修通 ${LEVEL_ORDER.filter((l) => finished.has(l.id)).length} / ${NODES.length} 站`;
    if (!travelTo) {
      const lamp = document.createElement('span');
      lamp.className = 'city-lit';
      lamp.textContent = `亮燈 ${lit} / ${total}`;
      h.append(lamp);
      // Letters in the bag: how many, never whose (H01 §18.39: that is for the player to work out).
      const mail = heldLetters({ quests: progress.quests, hasFound: (id) => found.has(id) }).length + (progress.quests[STRAY] === 'met' ? held(progress).length : 0);
      if (mail) {
        const m = document.createElement('span');
        m.className = 'city-lit city-mail';
        m.textContent = `✉ 身上 ${mail} 封信`;
        h.append(m);
      }
    }
    this.boats = riverWaiting(progress);
    this.sewing = festivalWaiting(source);
    this.basket = LEVEL_ORDER.some((L) => L.residents?.some((r) => r.id === CARRIER) && (basketWaiting(finished.has(L.id), progress.quests) || strayWaiting(finished.has(L.id), progress.quests)));
    const close = document.createElement('button');
    close.innerHTML = '關閉 <kbd>M</kbd>';
    close.addEventListener('click', () => this.toggle(false));
    head.append(h, close);

    const map = document.createElement('div');
    map.className = 'city-map';
    const art = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
    art.append(svg('image', { href: `${import.meta.env.BASE_URL}city.webp`, x: 0, y: 0, width: W, height: H }));
    // The loop's last segment (08 → 01) only once level 8 is finished or being stitched.
    const last = LEVEL_ORDER[NODES.length - 1];
    const loop = this.travelling === NODES.length - 1 || (!!last && finished.has(last.id));
    for (let i = 0; i < NODES.length - (loop ? 0 : 1); i++) {
      // While travelling, the segment being stitched starts as dashes under the growing red line.
      const done = !!LEVEL_ORDER[i] && finished.has(LEVEL_ORDER[i].id) && i !== this.travelling;
      const points = segment(i).map((p) => p.join(',')).join(' ');
      art.append(svg('polyline', { points, class: done ? 'city-route done' : 'city-route' }));
      if (i === this.travelling) art.append(svg('polyline', { points, pathLength: 1, class: 'city-route travel' }));
    }
    if (this.walking) this.runThread(art, this.walking.route);
    for (let i = 0; i < NODES.length; i++) {
      const L = LEVEL_ORDER[i];
      const [x, y] = NODES[i];
      const cls = ['city-dot'];
      if (L && finished.has(L.id)) cls.push('done');
      if (L === this.current) cls.push('here');
      if (!L) cls.push('closed');
      const dot = svg('circle', { cx: x, cy: y, r: L === this.current ? 24 : 16, class: cls.join(' ') });
      art.append(dot);
      const file = ICONS[i];
      if (!file) continue;
      // The badge replaces the dot once it has loaded; on error it is dropped and the dot stays.
      const size = L === this.current ? ICON_HERE : ICON_SIZE;
      const icon = svg('image', {
        href: `${import.meta.env.BASE_URL}assets/stations/${file}`,
        x: x - size / 2,
        y: y + ICON_DOWN - size / 2,
        width: size,
        height: size,
        class: cls.join(' ').replace('city-dot', 'city-icon'),
      });
      icon.addEventListener('load', () => dot.remove());
      icon.addEventListener('error', () => icon.remove());
      art.append(icon);
    }
    // Lights sit beside each label, above the route (the big view draws its own, larger).
    NODES.forEach(([x, y], i) => drawLights(art, lights[i] ?? [], x + 170, y - 46, 25, i === this.travelling ? 0 : -1));
    map.append(art);

    // Stations as HTML buttons over the map (focusable, readable at any size).
    NODES.forEach(([x, y], i) => map.append(this.station(i, x, y, finished, found)));

    const note = document.createElement('p');
    note.className = 'city-note';
    note.textContent = travelTo
      ? '按任意鍵或點一下略過。'
      : '上排是被單正面，下排是襯裡。紅線是已修通的路，點站名前往那一關。小窗：修好一站、完成委託、送到信，各亮一扇。';
    card.append(head, map, note);
    this.root.replaceChildren(card);
    if (!travelTo) {
      this.disposeFaces = cityFaces(card, map, note, LEVEL_ORDER.indexOf(this.current),
        i => this.station(i, 0, 0, finished, found), ICONS,
        (svgRoot, i, x) => drawLights(svgRoot, lights[i] ?? [], x + 170, 440, 36));
    }
    (card.querySelector<HTMLElement>('.atlas-labels .city-station.here') ??
      map.querySelector<HTMLElement>('.city-station.here') ?? close).focus();
  }

  /** The gold thread that runs along the road you take, with a bead at its tip. */
  private runThread(art: SVGElement, route: Route): void {
    const points = route.steps.flatMap((s) => (route.dir === 1 ? segment(s) : segment(s).reverse()));
    const line = svg('polyline', { points: points.map((p) => p.join(',')).join(' '), pathLength: 1, class: 'city-walk' });
    const bead = svg('circle', { r: 15, class: 'city-bead' });
    art.append(line, bead);
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const ms = walkMs(route.steps.length);
    const t0 = performance.now();
    const step = (now: number) => {
      if (!line.isConnected && now > t0 + 100) return;
      const t = reduced ? 1 : Math.max(0, Math.min(1, (now - t0) / ms));
      const u = t * t * (3 - 2 * t);
      line.style.strokeDashoffset = String(1 - u);
      const at = line.getPointAtLength(u * line.getTotalLength());
      bead.setAttribute('cx', String(at.x));
      bead.setAttribute('cy', String(at.y));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  private station(i: number, x: number, y: number, finished: Set<string>, found: Set<string>): HTMLElement {
    const L = LEVEL_ORDER[i];
    const num = String(i + 1).padStart(2, '0');
    const el = document.createElement('button');
    el.className = 'city-station';
    el.style.left = `${(x / W) * 100}%`;
    el.style.top = `${((y - LABEL_UP) / H) * 100}%`;
    const name = document.createElement('b');
    name.textContent = `${num} ${L ? L.name : FUTURE[i] ?? ''}`;
    el.append(name);
    if (!L) {
      el.disabled = true;
      el.classList.add('closed');
      el.title = '這一站還沒開放';
      return el;
    }
    const items = exploreItems(L);
    const n = items.filter((it) => found.has(it.id)).length;
    const marks = [finished.has(L.id) ? '✓' : '', items.length ? `✦${n}/${items.length}` : '', (this.basket && L.residents?.some((r) => r.id === CARRIER)) || (L.ferry && this.boats) ? '✉' : '', L.delivery && this.sewing ? '🧵' : ''].filter(Boolean);
    if (marks.length) {
      const m = document.createElement('span');
      m.textContent = marks.join(' ');
      el.append(m);
    }
    if (finished.has(L.id)) el.classList.add('done');
    if (L === this.current) {
      el.classList.add('here');
      el.title = '你在這一站';
      el.setAttribute('aria-current', 'location');
    } else el.title = `前往 ${L.name}`;
    el.addEventListener('click', () => {
      if (L === this.current) this.toggle(false);
      else this.pick(L);
    });
    return el;
  }

  /** ← → move between the open stations in route order. */
  private arrowKeys(e: KeyboardEvent): void {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const list = [...this.root.querySelectorAll<HTMLButtonElement>('.city-station:not(:disabled)')].filter(el => !el.closest('[hidden], [inert]'));
    if (!list.length) return;
    e.preventDefault();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const step = e.key === 'ArrowRight' ? 1 : -1;
    list[(at + step + list.length) % list.length].focus();
  }
}

