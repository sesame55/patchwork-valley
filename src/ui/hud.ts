import { TAILOR, TAILOR_AT, atQuilt, guestsHere } from '../game/festival';
import { forTouch } from './touch';
import { STIFF } from '../game/cloth';
import type { Game } from '../game/game';
import { type Guidance, guidance, stepsFor } from '../game/guide';
import { PATCH_BOARD, exploreItems, loadProgress, record, saveCheckpoint } from '../game/progress';
import { capture } from '../game/save';
import type { GameView } from '../render/view';
import { Cues } from './cues';
import { lineLength, lineSnag, raftDocked } from '../game/reel';

/** Seconds a resident's reply stays over their head. */
/** Long enough to read: six seconds, more for a letter read out. */
const talkSeconds = (line: string) => Math.max(6, 2 + line.length * 0.16);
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
function placePin(el: HTMLElement, at: { x: number; y: number }, actor: Rect, status: Rect): Rect | null {
  if (el.hidden) return null;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const gap = 14;
  let side: 'above' | 'left' | 'right' = 'above';
  let rect: Rect = { l: at.x - w / 2, r: at.x + w / 2, t: at.y - gap - h, b: at.y - gap };
  const onStatus = overlaps(rect, status); // the camera has come close: beside the eyelet instead
  if (onStatus || overlaps(rect, actor)) {
    side = !onStatus && (actor.l + actor.r) / 2 > at.x ? 'left' : 'right';
    rect =
      side === 'left'
        ? { l: at.x - gap - w, r: at.x - gap, t: at.y - h / 2, b: at.y + h / 2 }
        : { l: at.x + gap, r: at.x + gap + w, t: at.y - h / 2, b: at.y + h / 2 };
  }
  if (onStatus) {
    const down = Math.max(0, status.b + 6 - rect.t);
    rect = { ...rect, t: rect.t + down, b: rect.b + down };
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
  /** Goal arrow and button glow (toggle with the 提示 button or H). */
  readonly cues: Cues;
  /** Hint escalation: where and since when the player has been standing on the same goal. */
  private still = { title: '', x: 0, since: 0 };
  /** Level 3 on: one badge per toggle marked `badge`. */
  private readonly toggleBadges: { id: string; el: HTMLElement }[] = [];
  /** Level 5: body line and raft badges. */
  private reelBadges: { line: HTMLElement; raft: HTMLElement } | null = null;

  constructor(
    private readonly game: Game,
    private readonly view: GameView,
  ) {
    this.cues = new Cues(game, view);
    const ol = $('steps');
    const L = game.level;
    // Level-specific labels.
    $('badge-rack').hidden = !L.rack;
    if (L.rack?.name) $('badge-rack').firstChild!.textContent = `${L.rack.name} `;
    if (L.delivery) $('b-exit').parentElement!.firstChild!.textContent = '小車 ';
    $('pin-lower').firstChild!.textContent = L.cover && !L.rack ? '背面扣眼 ' : '低扣眼 ';
    // Exploration-only toggles (level 1's pocket) keep the plain 翻布 label.
    $('btn-flip').firstChild!.textContent = L.rack || L.toggles?.some((t) => !t.curio) ? '操作 ' : '翻布 ';
    if (L.rack) {
      $('win-title').textContent = '走出了補丁工坊';
      $('win-line').textContent = '工具架扣在高處，送布小車試著往前走了幾步。';
    }
    if (L.lines?.winTitle) $('win-title').textContent = L.lines.winTitle;
    if (L.lines?.winLine) $('win-line').textContent = L.lines.winLine;
    if (L.toggles) {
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
    if (L.reel) {
      const exitBadge = $('b-exit').parentElement!;
      exitBadge.firstChild!.textContent = L.reelStages ? '窗 ' : '布籃 ';
      const make = (name: string) => {
        const span = document.createElement('span');
        span.className = 'badge';
        span.append(`${name} `);
        const b = document.createElement('b');
        span.append(b);
        exitBadge.before(span);
        return b;
      };
      this.reelBadges = {
        line: make('身線'),
        raft: make(L.ferry ? '渡筏' : L.sorter ? '分揀盤' : L.reelStages ? '這一段' : '風箱'),
      };
    }
    if (L.noBridge) {
      // H01 §10: this level has no cloth bridge — the line is the body line instead.
      for (const id of ['b-anchor', 'b-tension', 'b-cloth']) $(id).closest('.badge')!.setAttribute('hidden', '');
      $('pin-upper').hidden = true;
      $('pin-lower').hidden = true;
      $('btn-upper').firstChild!.textContent = '（無布橋） ';
      $('btn-lower').hidden = true;
    }
    this.steps = stepsFor(L).map((label) => {
      const li = document.createElement('li');
      li.textContent = label;
      ol.append(li);
      return li;
    });
  }

  private readonly badges = document.querySelector<HTMLElement>('.badges')!;

  /** Per-frame: move pins/hint (cheap), rebuild text only when state changed. */
  update(): void {
    const g = this.game;
    const s = g.state;
    const p = s.player;
    // Level 8 ending overlay (render/quiltEnding.ts drives the timeline).
    const end = this.view.ending;
    $('view').parentElement?.classList.toggle('quilt-ending', !!g.level.flipEnding && s.won && !s.roaming);
    const veil = $('ending-veil');
    if (veil.style.opacity !== String(end.veil)) veil.style.opacity = String(end.veil);
    const caption = $('ending-caption');
    caption.hidden = !end.caption;
    if (caption.textContent !== end.caption) caption.textContent = end.caption;
    // The event line sits over the scene, so it fades out a few seconds after each new message.
    // Game.noticeFaded runs on the interface clock, which keeps going after the win (H01 §17.5 #4).
    $('note').classList.toggle('fade', g.noticeFaded);
    // Mended: the parts list has nothing left to say, only what can still be worked stays.
    this.badges.classList.toggle('mended', s.won);
    // Nothing to read off while an ending plays; upright on a phone its caption lies here.
    this.badges.style.visibility = g.showing ? 'hidden' : '';

    // Screen-space layout: eyelet labels step aside from the actor, the hint steps above labels.
    const lo = this.view.project(p.x - 0.26, p.y - 0.02, 0);
    const hi = this.view.project(p.x + 0.26, p.y + 0.95, 0);
    const actor: Rect = { l: lo.x, r: hi.x, t: hi.y, b: lo.y };
    const pinU = $('pin-upper');
    const pinL = $('pin-lower');
    // In the back layer (H01 §18.13) the eyelets are out of reach: no labels.
    const away = !!g.state.layer || !!g.state.layerMove || g.showing;
    pinU.classList.toggle('away', away);
    pinL.classList.toggle('away', away);
    const row = document.querySelector<HTMLElement>('.badges')!;
    const status: Rect = { l: row.offsetLeft, r: row.offsetLeft + row.offsetWidth, t: row.offsetTop, b: row.offsetTop + row.offsetHeight };
    const rects = away
      ? []
      : [placePin(pinU, this.view.eyeletScreen('upper'), actor, status), placePin(pinL, this.view.eyeletScreen('lower'), actor, status)].filter(
          (r): r is Rect => r !== null,
        );

    const guide = guidance(g);
    this.cues.update(guide);
    const nudge = this.nudge(guide);
    // A failure nudge replaces the short “還缺…” hint; a stand-still nudge only fills an empty one.
    const hintText = nudge.startsWith('缺的是') ? nudge : guide.hint || nudge;
    const hint = $('hint');
    let hintRect: Rect | null = null;
    if (hintText && !g.frozen) {
      const at = this.view.project(p.x, p.y + 1.05, 0);
      const w = hint.offsetWidth;
      const h = hint.offsetHeight;
      // Whole inside the view, also at a level's far ends.
      at.x = Math.max(w / 2 + 4, Math.min($('view').clientWidth - w / 2 - 4, at.x));
      let y = at.y;
      for (let i = 0; i < 2; i++) {
        const clash = rects.find((r) => overlaps({ l: at.x - w / 2, r: at.x + w / 2, t: y - h, b: y }, r));
        if (!clash) break;
        y = clash.t - 8;
      }
      hint.style.left = `${at.x}px`;
      hint.style.top = `${y}px`;
      hintRect = { l: at.x - w / 2, r: at.x + w / 2, t: y - h, b: y };
    }
    this.placeSpeech(actor, hintRect);

    const walkable = g.walkable;
    const slack = g.slack;
    const key = [
      s.anchor, s.tension, s.flipped, g.lowerOpen, s.unlocked, s.won, s.roaming, walkable, slack, g.settled, g.canFlip(),
      s.latched, g.rackAtTop, s.doorOpening, g.doorPull, s.sample, g.interactions().map((i) => i.id + i.ready).join(','),
      Object.values(s.toggles).join(','), s.critter.found, s.critter.at, s.cartStarted, s.cart >= 1, s.delivered,
      guide.title, guide.hint, nudge, s.noticeId, this.view.oblique, this.view.endingDone,
      s.reel.hooked, s.reel.teeth, s.reel.latched, s.reel.wrapped, s.ferry.riding, s.ferry.basket, s.river.stop,
      g.reelDef?.blocks && s.reel.hooked ? !!lineSnag(g) : false,
      s.stage, Math.round(s.sew * 10),
      g.level.reel && s.reel.hooked ? Math.round(lineLength(g) * 10) : 0,
      g.level.ferry ? Math.round(s.ferry.raftX * 4) : 0,
      s.sorter.basket, s.sorter.loops,
    ].join('|');
    if (key === this.key) return;
    this.key = key;
    this.recordProgress();

    // Badges: where it's stitched, tension, passable, exit.
    const names = g.level.lines?.anchors;
    $('b-anchor').textContent = names
      ? names[s.anchor === 'upper' ? 0 : s.anchor === 'lower' ? 1 : 2]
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
      ? s.roaming
        ? '已修通'
        : '已抵達'
      : s.unlocked
        ? '已打開'
        : s.doorOpening
          ? g.doorPull < 1
            ? `門捲起 ${Math.round(g.doorPull * 100)}%`
            : '開門中…'
          : g.level.doorBar
            ? '門栓未開'
            : g.level.exit.requires
              ? `還差 ${missing.length} 件`
              : '縫死未開';
    for (const { id, el } of this.toggleBadges) {
      el.parentElement!.classList.toggle('part-done', !!s.toggles[id]);
      el.textContent = s.toggles[id] ? '完成' : '未完成';
      el.className = s.toggles[id] ? '' : 'warn';
    }
    exit.className = s.unlocked ? '' : s.doorOpening ? 'dim' : 'warn';
    if (g.level.delivery) {
      const miss = g.deliveryMissing().length;
      exit.textContent = s.won
        ? '已領收'
        : s.delivered
          ? '布籃已送達'
          : s.cartStarted
            ? s.cart < 1
              ? '運送中…'
              : '布籃上升中…'
            : `停站，還差 ${miss} 件`;
      exit.className = s.delivered ? '' : s.cartStarted ? 'dim' : 'warn';
    }
    if (g.level.rack) {
      const rack = $('b-rack');
      rack.textContent = s.latched ? '已扣住' : g.rackAtTop ? '升到頂，可扣' : s.rack > 0.05 || g.rackTarget() > 0 ? '抬起中' : '放下';
      rack.className = s.latched ? '' : g.rackAtTop ? '' : 'dim';
    }

    if (this.reelBadges) this.fillReelBadges(exit);

    // Pins & buttons.
    pinL.hidden = !g.lowerOpen || !!g.level.noBridge;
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
    if (g.level.noBridge) btn('btn-upper').disabled = true;
    if (g.level.reel) {
      // With the line hooked, E/Q/X act on the body line (H01 §10); otherwise on the bridge.
      const line = s.reel.hooked || !!g.level.noBridge;
      const label = (id: string, text: string) => {
        const el = btn(id).firstChild!;
        if (el.textContent !== text) el.textContent = text;
      };
      label('btn-tight', line ? '拉進 ' : '收線 ');
      label('btn-loose', line ? '退回 ' : '放線 ');
      label('btn-cut', line ? '收回身線 ' : '拆線 ');
      if (line) {
        btn('btn-tight').disabled = !s.reel.hooked || s.reel.latched;
        btn('btn-loose').disabled = !s.reel.hooked || s.reel.latched || s.reel.teeth === 0;
        btn('btn-cut').disabled = !s.reel.hooked;
      }
    }
    $('oblique').setAttribute('aria-pressed', String(this.view.oblique));

    // Goal panel.
    this.steps.forEach((li, i) => {
      const done = guide.done ? guide.done[i] : i + 1 < guide.step;
      li.className = done ? 'done' : i + 1 === guide.step ? 'now' : '';
    });
    $('goal').textContent = guide.title;
    $('guide').textContent = forTouch(guide.text);
    $('note').textContent = forTouch(s.notice);
    hint.hidden = !hintText || g.frozen;
    hint.textContent = hintText;
    hint.classList.toggle('nudge', !!nudge && hintText === nudge);
    $('goal').classList.toggle('goal-nudge', !!nudge && this.cues.on);

    // Win card.
    // Level 4 holds the card until the ending sweep finishes (any key skips it).
    $('win').hidden = !s.won || !this.view.endingDone || s.roaming;
    if (s.won) {
      const t = Math.round(s.time);
      $('win-time').textContent =
        `用時 ${Math.floor(t / 60)} 分 ${t % 60} 秒` +
        (g.level.sample ? `　補丁樣片：${g.hasFound('shop-sample') ? '已找到' : '未找到'}` : '') +
        (g.toggle('seat') ? `　布夾修補：${g.hasFound('lane-seat') ? '已完成' : '未完成'}` : '') +
        (g.toggle('ticket') ? `　舊布票：${g.hasFound('plaza-ticket') ? '已翻看' : '未翻看'}` : '') +
        (g.toggle('ripple') ? `　波紋拓印：${g.hasFound('ferry-ripple') ? '已拓下' : '未拓下'}` : '') +
        (g.toggle('stamp') ? `　回郵章拓印：${g.hasFound('dye-stamp') ? '已拓下' : '未拓下'}` : '') +
        (g.toggle('windowRubbing') ? `　家的窗格拓印：${g.hasFound('home-window') ? '已拓下' : '未拓下'}` : '') +
        (g.level.sorter ? `　繞圈郵戳：${g.hasFound(g.level.sorter.collect) ? '已取得' : '未取得'}` : '') +
        this.exploreLine();
    }
    const board = $('patch-board');
    board.hidden = !(s.won && g.level.delivery);
    if (!board.hidden) this.fillPatchBoard(board);
  }

  /**
   * H01 §07 hint escalation: after ~8 s standing still on the same goal, or two failed F presses
   * on the same thing, say in one line where to go (direction from the cue target) or what to press.
   */
  private nudge(guide: Guidance): string {
    const g = this.game;
    const s = g.state;
    const p = s.player;
    const now = performance.now() / 1000;
    if (this.still.title !== guide.title || Math.abs(p.x - this.still.x) > 0.4 || s.won) {
      this.still = { title: guide.title, x: p.x, since: now };
    }
    // Two failures on the thing still in reach: name what is missing.
    const it = g.focus;
    if (s.fails >= 2 && it && !it.ready && it.id + (it.toggle ?? '') === s.failKey)
      return `缺的是：${it.reason.replace(/。.*$/, '')}`;
    if (now - this.still.since < 8) return '';
    const t = this.cues.targetFor(guide);
    if (t) {
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const h = dx > 0.3 ? '右' : dx < -0.3 ? '左' : '';
      const v = dy > 0.6 ? '上' : dy < -0.6 ? '下' : '';
      if (h || v) return `往${h}${v}走：${guide.title}`;
    }
    const key = /按 ?([12EQFX])/.exec(guide.text)?.[1];
    return key ? `按 ${key}：${guide.title}` : guide.title;
  }

  /** 補丁匠's line while the player is near them (same layer, within ~1.6 units), or a resident's reply. */
  private placeSpeech(actor: Rect, hint: Rect | null): void {
    const g = this.game;
    const P = g.level.patcher;
    const el = $('speech');
    const p = g.state.player;
    // A resident just talked to (H01 §18.11): their line, for talkSeconds or until you walk away.
    const talk = g.state.talk;
    const talkAt = talk && (talk.id === TAILOR && guestsHere(g) ? { ...TAILOR_AT, z: -0.24 } : this.view.residentPosition(talk.id));
    const who = talk && g.level.residents?.find((r) => r.id === talk.id);
    const since = talk ? g.state.uiTime - talk.at : -1;
    if (talk && talkAt && since >= 0 && since < talkSeconds(talk.line) && (talk.far || Math.abs(p.x - (who?.from ?? talkAt).x) < 2.2)) {
      el.dataset.who = who?.name ?? '';
      const b = who?.bubble;
      this.showSpeech(el, talk.line, b ? { x: b.x, y: b.y - 1.15, z: 0 } : talkAt, actor, hint);
      return;
    }
    const at = this.view.patcherPosition();
    const near = !!P && !!at && Math.abs(p.x - at.x) < 1.6 && Math.abs(p.y - at.y) < 0.6;
    const ending = !!P && g.state.won && P.after?.when === 'won' && this.view.endingDone && !atQuilt(g);
    if (!P || !at || !(near || ending)) {
      el.hidden = true;
      return;
    }
    el.dataset.who = '補丁匠';
    this.showSpeech(el, g.patcherAfter && P.after ? P.after.line : P.line, at, actor, hint);
  }

  private showSpeech(el: HTMLElement, line: string, at: { x: number; y: number; z: number }, actor: Rect, hint: Rect | null): void {
    if (el.textContent !== line) el.textContent = line;
    el.hidden = false;
    const pos = this.view.project(at.x, at.y + 1.15, at.z);
    // Keep clear of the actor's head and of the hint over it: lift above whichever is in the way.
    let y = pos.y;
    for (const r of [actor, hint])
      if (r && overlaps({ l: pos.x - el.offsetWidth / 2, r: pos.x + el.offsetWidth / 2, t: y - el.offsetHeight, b: y }, r)) y = r.t - 10;
    // Inside the view, and below the status line where that lies over the scene.
    const w = el.offsetWidth / 2 + 4;
    const x = Math.max(w, Math.min(this.badges.parentElement!.clientWidth - w, pos.x));
    const B = this.badges;
    const under = getComputedStyle(B).position === 'absolute' && x - w < B.offsetLeft + B.offsetWidth ? B.offsetTop + B.offsetHeight : 0;
    y = Math.max(y, under + 4 + el.offsetHeight);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  /** Body-line levels: line length, then the raft (level 5) or bellows (level 6), and the basket. */
  private fillReelBadges(exit: HTMLElement): void {
    const g = this.game;
    const s = g.state;
    const R = g.reelDef!;
    const { line, raft } = this.reelBadges!;
    if (s.reel.hooked) {
      const len = lineLength(g);
      const snag = lineSnag(g);
      line.textContent = snag
        ? `擦到${snag.name}`
        : `${Math.min(len, R.maxLength).toFixed(1)} / ${R.maxLength}${s.reel.wrapped ? '（繞柱）' : ''}`;
      line.className = snag || len > R.maxLength - 0.6 ? 'warn' : '';
    } else {
      line.textContent = '未牽線';
      line.className = 'dim';
    }
    const stages = g.level.reelStages;
    if (stages) {
      // Level 8: which stage is being pulled, then how far the window has come together.
      if (s.won) raft.textContent = '路接好了';
      else if (R.finale) raft.textContent = `${R.label ?? ''}：白線 ${Math.round(s.sew * 100)}%`;
      else raft.textContent = `${R.label ?? ''}：${s.reel.latched ? '已扣住' : `${s.reel.teeth}/${R.teeth} 齒`}`;
      raft.className = s.won || s.reel.latched || s.sew >= 1 ? '' : s.reel.teeth ? 'dim' : 'warn';
      exit.textContent = s.stage >= 2 ? '兩片合上了' : s.stage === 1 ? '左半扣好' : '還分開';
      exit.className = s.stage >= 2 ? '' : 'warn';
      return;
    }
    if (g.level.sorter) {
      // Level 7: which outlet the disc points at, then where the basket is.
      const way = s.reel.teeth < 0 ? '上層' : s.reel.teeth > 0 ? '下層' : '中間';
      raft.textContent = s.reel.latched ? `${way}・已扣住` : way;
      raft.className = s.reel.latched ? '' : s.reel.teeth ? 'dim' : 'warn';
      const b = s.sorter.basket;
      exit.textContent = b === 'delivered' ? '已送往歪窗' : b === 'tray' ? '在托盤' : '分揀中';
      exit.className = b === 'tray' ? 'warn' : '';
      return;
    }
    if (!g.level.ferry) {
      raft.textContent = s.reel.latched ? '已扣住' : `${s.reel.teeth}/${R.teeth} 齒`;
      raft.className = s.reel.latched ? '' : s.reel.teeth ? 'dim' : 'warn';
      exit.textContent = s.won ? '已送下坡' : '在缸沿台';
      exit.className = s.won ? '' : 'warn';
      return;
    }
    const f = s.ferry;
    raft.textContent = f.riding
      ? s.river.stop === 'wait'
        ? '停在河中央'
        : '行駛中'
      : s.reel.latched && raftDocked(g, 'near')
        ? '已扣住'
        : raftDocked(g, 'near')
          ? '靠岸'
          : raftDocked(g, 'far')
            ? '對岸'
            : '中段';
    raft.className = f.riding ? 'dim' : s.reel.latched ? '' : 'warn';
    exit.textContent = f.basket === 'handed' ? '已交給染坊' : f.basket === 'raft' ? '在筏上' : '在左岸';
    exit.className = f.basket === 'bank' ? 'warn' : '';
  }

  /** Win card: ✦ exploration finds of this level, this run or an earlier one. */
  private exploreLine(): string {
    const items = exploreItems(this.game.level);
    if (!items.length) return '';
    const found = new Set(loadProgress().found);
    const s = this.game.state;
    const has = (id: string) =>
      found.has(id) ||
      (this.game.level.critter?.id === id && s.critter.found) ||
      (this.game.level.toggles ?? []).some((t) => t.collect === id && s.toggles[t.id]);
    const n = items.filter((i) => has(i.id)).length;
    return `\n✦ 探索 ${n}/${items.length}：${items.map((i) => `${i.name}${has(i.id) ? '✓' : '？'}`).join('　')}`;
  }

  /** Whether the player has done anything in this level yet (main.ts sets it; H01 §18.9). */
  played: () => boolean = () => true;

  /** Remember finished levels and found collectibles (H01 §07). */
  private recordProgress(): void {
    const g = this.game;
    const s = g.state;
    if (s.won) record('levels', g.level.id);
    if (s.sample) record('found', 'shop-sample');
    for (const t of g.level.toggles ?? []) if (t.collect && s.toggles[t.id]) record('found', t.collect);
    if (g.level.critter && s.critter.found) record('found', g.level.critter.id);
    if (g.level.sorter && s.sorter.postmark) record('found', g.level.sorter.collect);
    // A stable checkpoint while the level is unfinished (nothing moving; see save.ts), once the level
    // has actually been played: just opening it must not leave a "continue from here" behind.
    if (!this.played()) return;
    const c = capture(g);
    if (c) saveCheckpoint(g.level.id, c);
  }

  /** Plaza ending: one cell per collectible from the whole chapter, found or missing. */
  private fillPatchBoard(board: HTMLElement): void {
    const found = new Set(loadProgress().found);
    board.replaceChildren(
      ...PATCH_BOARD.map((c) => {
        const cell = document.createElement('div');
        const has = found.has(c.id);
        cell.className = has ? 'cell found' : 'cell';
        cell.textContent = c.name;
        if (has) cell.style.background = c.color;
        return cell;
      }),
    );
    const all = PATCH_BOARD.every((c) => found.has(c.id));
    $('win-line').textContent = all
      ? '三塊補丁都找齊了。補丁匠把整塊補丁板縫上了新的站牌。'
      : (this.game.level.lines?.winLine ?? '');
  }
}

