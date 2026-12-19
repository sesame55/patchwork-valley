import { STIFF } from '../game/cloth';
import type { Game } from '../game/game';
import { STEPS, guidance } from '../game/guide';
import type { GameView } from '../render/view';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** DOM overlay: status badges, eyelet pins, context hint, goal panel, win card. */
export class Hud {
  private key = '';
  private readonly steps: HTMLLIElement[];

  constructor(
    private readonly game: Game,
    private readonly view: GameView,
  ) {
    const ol = $('steps');
    this.steps = STEPS.map((label) => {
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

    const up = this.view.eyeletScreen('upper');
    const pinU = $('pin-upper');
    pinU.style.left = `${up.x}px`;
    pinU.style.top = `${up.y - 12}px`;
    const lo = this.view.eyeletScreen('lower');
    const pinL = $('pin-lower');
    pinL.style.left = `${lo.x}px`;
    pinL.style.top = `${lo.y - 12}px`;

    const guide = guidance(g);
    const hint = $('hint');
    if (guide.hint && !s.won) {
      const at = this.view.project(p.x, p.y + 1.05, 0);
      hint.style.left = `${at.x}px`;
      hint.style.top = `${at.y}px`;
    }

    const walkable = g.walkable;
    const key = [
      s.anchor, s.tension, s.flipped, s.unlocked, s.won, walkable, g.settled, g.canFlip(),
      guide.title, guide.hint, s.noticeId, this.view.oblique,
    ].join('|');
    if (key === this.key) return;
    this.key = key;

    // Badges: where it's stitched, tension, passable, exit.
    $('b-anchor').textContent =
      s.anchor === 'upper' ? '右岸上扣眼' : s.anchor === 'lower' ? '背面低扣眼' : '只縫左岸（垂下）';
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
    } else if (walkable) clothText = s.anchor === 'lower' ? '坡道，可通行' : '布橋，可通行';
    else {
      clothText = '太鬆，踩不住';
      clothClass = 'warn';
    }
    cloth.textContent = clothText;
    cloth.className = clothClass;
    const exit = $('b-exit');
    exit.textContent = s.won ? '已抵達' : s.unlocked ? '已打開' : '縫死未開';
    exit.className = s.unlocked ? '' : 'warn';

    // Pins & buttons.
    pinL.hidden = !s.flipped;
    pinU.classList.toggle('active', s.anchor === 'upper');
    pinL.classList.toggle('active', s.anchor === 'lower');
    const btn = (id: string) => $<HTMLButtonElement>(id);
    btn('btn-upper').setAttribute('aria-pressed', String(s.anchor === 'upper'));
    btn('btn-lower').setAttribute('aria-pressed', String(s.anchor === 'lower'));
    btn('btn-lower').disabled = !s.flipped;
    btn('btn-tight').disabled = s.anchor === 'hang' || s.tension >= 1;
    btn('btn-loose').disabled = s.anchor === 'hang' || s.tension <= 0;
    btn('btn-flip').disabled = !g.canFlip();
    btn('btn-cut').disabled = s.anchor === 'hang';
    $('oblique').setAttribute('aria-pressed', String(this.view.oblique));

    // Goal panel.
    this.steps.forEach((li, i) => {
      li.className = i + 1 < guide.step ? 'done' : i + 1 === guide.step ? 'now' : '';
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
      $('win-time').textContent = `用時 ${Math.floor(t / 60)} 分 ${t % 60} 秒`;
    }
  }
}
