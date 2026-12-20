import { STIFF } from '../game/cloth';
import type { Game } from '../game/game';
import { guidance, stepsFor } from '../game/guide';
import type { GameView } from '../render/view';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

interface Rect {
  l: number;
  r: number;
  t: number;
  b: number;
}
const PAD = 4;
const overlaps = (a: Rect, b: Rect) => a.l < b.r + PAD && a.r > b.l - PAD && a.t < b.b + PAD && a.b > b.t - PAD;

/**
 * Put an eyelet label above its eyelet; if that covers the actor, move it to the side
 * away from the actor; if it still covers the actor (close-up), fade it.
 * Returns the label's screen rect, or null when hidden.
 */
function placePin(el: HTMLElement, at: { x: number; y: number }, actor: Rect): Rect | null {
  if (el.hidden) return null;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const gap = 14;
  let side: 'above' | 'left' | 'right' = 'above';
  let rect: Rect = { l: at.x - w / 2, r: at.x + w / 2, t: at.y - gap - h, b: at.y - gap };
  if (overlaps(rect, actor)) {
    side = (actor.l + actor.r) / 2 > at.x ? 'left' : 'right';
    rect =
      side === 'left'
        ? { l: at.x - gap - w, r: at.x - gap, t: at.y - h / 2, b: at.y + h / 2 }
        : { l: at.x + gap, r: at.x + gap + w, t: at.y - h / 2, b: at.y + h / 2 };
  }
  el.dataset.side = side;
  el.classList.toggle('faded', overlaps(rect, actor));
  el.style.left = `${rect.l}px`;
  el.style.top = `${rect.t}px`;
  return rect;
}

/** DOM overlay: status badges, eyelet pins, context hint, goal panel, win card. */
export class Hud {
  private key = '';
  private readonly steps: HTMLLIElement[];
  /** Level 3 on: one badge per toggle marked `badge`. */
  private readonly toggleBadges: { id: string; el: HTMLElement }[] = [];

  constructor(
    private readonly game: Game,
    private readonly view: GameView,
  ) {
    const ol = $('steps');
    const L = game.level;
    // Level-specific labels.
    $('badge-rack').hidden = !L.rack;
    $('pin-lower').firstChild!.textContent = L.cover && !L.rack ? '背面扣眼 ' : '低扣眼 ';
    $('btn-flip').firstChild!.textContent = L.rack || L.toggles ? '操作 ' : '翻布 ';
    if (L.rack) {
      $('win-title').textContent = '走出了補丁工坊';
      $('win-line').textContent = '工具架扣在高處，送布小車試著往前走了幾步。';
    }
    if (L.toggles) {
      $('win-title').textContent = '走出了雙層曬布巷';
      $('win-line').textContent = '曬布重新掛起，兩戶又能互送布了。';
      const exitBadge = $('b-exit').parentElement!;
      for (const t of L.toggles.filter((t) => t.badge)) {
        const span = document.createElement('span');
        span.className = 'badge';
        span.dataset.toggle = t.id;
        span.append(`${t.name} `);
        const b = document.createElement('b');
        span.append(b);
        exitBadge.before(span);
        this.toggleBadges.push({ id: t.id, el: b });
      }
    }
    this.steps = stepsFor(L).map((label) => {
      const li = document.createElement('li');
      li.textContent = label;
      ol.append(li);
      return li;
    });
  }

  /** Per-frame: move pins/hint (cheap), rebuild text only when state changed. */
  update(): void {
    const g = this.game;
    const s = g.state;
    const p = s.player;

    // Screen-space layout: eyelet labels step aside from the actor, the hint steps above labels.
    const lo = this.view.project(p.x - 0.26, p.y - 0.02, 0);
    const hi = this.view.project(p.x + 0.26, p.y + 0.95, 0);
    const actor: Rect = { l: lo.x, r: hi.x, t: hi.y, b: lo.y };
    const pinU = $('pin-upper');
    const pinL = $('pin-lower');
    const rects = [
      placePin(pinU, this.view.eyeletScreen('upper'), actor),
      placePin(pinL, this.view.eyeletScreen('lower'), actor),
    ].filter((r): r is Rect => r !== null);

    const guide = guidance(g);
    const hint = $('hint');
    if (guide.hint && !s.won) {
      const at = this.view.project(p.x, p.y + 1.05, 0);
      const w = hint.offsetWidth;
      const h = hint.offsetHeight;
      let y = at.y;
      for (let i = 0; i < 2; i++) {
        const clash = rects.find((r) => overlaps({ l: at.x - w / 2, r: at.x + w / 2, t: y - h, b: y }, r));
        if (!clash) break;
        y = clash.t - 8;
      }
      hint.style.left = `${at.x}px`;
      hint.style.top = `${y}px`;
    }

    const walkable = g.walkable;
    const slack = g.slack;
    const key = [
      s.anchor, s.tension, s.flipped, s.unlocked, s.won, walkable, slack, g.settled, g.canFlip(),
      s.latched, g.rackAtTop, s.doorOpening, s.sample, g.interactions().map((i) => i.id + i.ready).join(','),
      Object.values(s.toggles).join(','),
      guide.title, guide.hint, s.noticeId, this.view.oblique,
    ].join('|');
    if (key === this.key) return;
    this.key = key;

    // Badges: where it's stitched, tension, passable, exit.
    $('b-anchor').textContent = g.level.toggles
      ? s.anchor === 'upper'
        ? '高處上扣眼'
        : s.anchor === 'lower'
          ? '送布口低扣眼'
          : '只縫中央架（垂下）'
      : s.anchor === 'upper'
        ? '右岸上扣眼'
        : s.anchor === 'lower'
          ? '背面低扣眼'
          : '只縫左岸（垂下）';
    const tension = $('b-tension');
    tension.textContent = s.anchor === 'hang' ? '—' : `${Math.round(s.tension * 100)}%`;
    const meter = $('b-meter');
    meter.style.width = s.anchor === 'hang' ? '0' : `${s.tension * 100}%`;
    meter.classList.toggle('ok', s.anchor === 'lower' || s.tension >= STIFF);
    const cloth = $('b-cloth');
    let clothText: string;
    let clothClass = '';
    if (s.anchor === 'hang') {
      clothText = '垂下，不能走';
      clothClass = 'dim';
    } else if (!g.settled) {
      clothText = '穿線中…';
      clothClass = 'dim';
    } else if (slack) {
      clothText = '太鬆，過不去';
      clothClass = 'warn';
    } else clothText = s.anchor === 'lower' ? '坡道，可通行' : '布橋，可通行';
    cloth.textContent = clothText;
    cloth.className = clothClass;
    const exit = $('b-exit');
    const missing = g.missing();
    exit.textContent = s.won
      ? '已抵達'
      : s.unlocked
        ? '已打開'
        : s.doorOpening
          ? '開門中…'
          : g.level.doorBar
            ? '門栓未開'
            : g.level.exit.requires
              ? `還差 ${missing.length} 件`
              : '縫死未開';
    for (const { id, el } of this.toggleBadges) {
      el.textContent = s.toggles[id] ? '完成' : '未完成';
      el.className = s.toggles[id] ? '' : 'warn';
    }
    exit.className = s.unlocked ? '' : s.doorOpening ? 'dim' : 'warn';
    if (g.level.rack) {
      const rack = $('b-rack');
      rack.textContent = s.latched ? '已扣住' : g.rackAtTop ? '升到頂，可扣' : s.rack > 0.05 || g.rackTarget() > 0 ? '抬起中' : '放下';
      rack.className = s.latched ? '' : g.rackAtTop ? '' : 'dim';
    }

    // Pins & buttons.
    pinL.hidden = !g.lowerOpen;
    if (pinL.hidden) pinL.classList.remove('faded');
    pinU.classList.toggle('active', s.anchor === 'upper');
    pinL.classList.toggle('active', s.anchor === 'lower');
    const btn = (id: string) => $<HTMLButtonElement>(id);
    btn('btn-upper').setAttribute('aria-pressed', String(s.anchor === 'upper'));
    btn('btn-lower').setAttribute('aria-pressed', String(s.anchor === 'lower'));
    btn('btn-lower').disabled = !g.lowerOpen;
    btn('btn-tight').disabled = s.anchor === 'hang' || s.tension >= 1;
    btn('btn-loose').disabled = s.anchor === 'hang' || s.tension <= 0;
    btn('btn-flip').disabled = g.interactions().length === 0;
    btn('btn-cut').disabled = s.anchor === 'hang';
    $('oblique').setAttribute('aria-pressed', String(this.view.oblique));

    // Goal panel.
    this.steps.forEach((li, i) => {
      const done = guide.done ? guide.done[i] : i + 1 < guide.step;
      li.className = done ? 'done' : i + 1 === guide.step ? 'now' : '';
    });
    $('goal').textContent = guide.title;
    $('guide').textContent = guide.text;
    $('note').textContent = s.notice;
    hint.hidden = !guide.hint || s.won;
    hint.textContent = guide.hint;

    // Win card.
    $('win').hidden = !s.won;
    if (s.won) {
      const t = Math.round(s.time);
      $('win-time').textContent =
        `用時 ${Math.floor(t / 60)} 分 ${t % 60} 秒` +
        (g.level.sample ? `　補丁樣片：${s.sample ? '已找到' : '未找到'}` : '') +
        (g.toggle('seat') ? `　布夾修補：${s.toggles.seat ? '已完成' : '未完成'}` : '');
    }
  }
}
