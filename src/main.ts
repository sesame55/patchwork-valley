import { Game } from './game/game';
import { TENSION_STEP } from './game/game';
import { exploreItems, loadProgress } from './game/progress';
import { Book } from './ui/book';
import { LEVEL_ORDER, levelFromUrl, levelUrl, nextLevel } from './level';
import { loadAssets } from './render/assets';
import { GameView } from './render/view';
import { Hud } from './ui/hud';

const STEP = 1 / 120;

async function start() {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const level = levelFromUrl(location.search);
  const game = new Game(level);
  document.title = `世界從接縫打開｜${level.name}`;
  document.querySelector('header .kicker')!.textContent = level.kicker;
  // Character and cloth texture are shared; each level has its own scene (levels 2–4 also a props file).
  const assets = await loadAssets(level.id, level.usesAssetManifest);
  document.getElementById('assets')!.textContent =
    `資產｜角色：${assets.status.character}　場景：${assets.status.scene}` +
    `　機關：${assets.status.props}` +
    `　布料材質：${assets.status.clothTexture}`;

  let view: GameView;
  try {
    view = new GameView(canvas, level, assets);
  } catch (e) {
    document.getElementById('error')!.hidden = false;
    console.error(e);
    return;
  }
  view.closeup = new URLSearchParams(location.search).has('closeup');
  const hud = new Hud(game, view);
  const book = new Book(level);

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    view.resize(r.width, r.height);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------- level navigation ----------
  // One compact select instead of a row of links, so the header stays on one line (✓ done, ✦ finds).
  const picker = document.getElementById('levels') as HTMLSelectElement;
  const finished = new Set(loadProgress().levels);
  const found = new Set(loadProgress().found);
  LEVEL_ORDER.forEach((l, i) => {
    const o = document.createElement('option');
    o.value = levelUrl(l, location.search);
    const items = exploreItems(l);
    const n = items.filter((x) => found.has(x.id)).length;
    o.textContent =
      `${String(i + 1).padStart(2, '0')} ${l.name}` +
      (finished.has(l.id) ? ' ✓' : '') +
      (items.length ? ` ✦${n}/${items.length}` : '');
    o.selected = l === level;
    picker.append(o);
  });
  picker.addEventListener('change', () => location.assign(picker.value));
  const next = nextLevel(level);
  const nextButton = document.getElementById('next-level') as HTMLButtonElement;
  if (next) {
    nextButton.hidden = false;
    // H01 §11: chapter 1 ends at the plaza; the basket leads into chapter 2.
    nextButton.textContent = level.delivery ? `跟著布籃走：${next.name}` : `前往下一關：${next.name}`;
    nextButton.addEventListener('click', () => location.assign(levelUrl(next, location.search)));
    if (level.delivery) {
      const first = LEVEL_ORDER[0];
      const again = document.getElementById('first-level') as HTMLButtonElement;
      again.hidden = false;
      again.textContent = `回到第一關：${first.name}`;
      again.addEventListener('click', () => location.assign(levelUrl(first, location.search)));
    }
  } else {
    // Last level: the chapter is done; offer the start again (the title bar picks any level).
    const first = LEVEL_ORDER[0];
    nextButton.hidden = false;
    nextButton.textContent = `回到第一關：${first.name}`;
    nextButton.addEventListener('click', () => location.assign(levelUrl(first, location.search)));
  }

  // ---------- input ----------
  const held = new Set<number>(); // keyboard directions
  const touch = new Set<number>(); // on-screen buttons
  let jump = false;
  /** Click-to-walk: world X the actor walks toward, cleared on arrival, key input or when blocked. */
  let walkTarget: { x: number; y: number } | null = null;
  let stuckTicks = 0;
  const marker = document.getElementById('walk-marker')!;

  const act = (action: string) => {
    switch (action) {
      case 'thread-upper': game.thread('upper'); break;
      case 'thread-lower': game.thread('lower'); break;
      case 'tighten': game.adjustTension(TENSION_STEP); break;
      case 'loosen': game.adjustTension(-TENSION_STEP); break;
      case 'flip': game.interact(); break;
      case 'cut': game.cut(); break;
      case 'jump': jump = true; break;
      case 'oblique': view.oblique = !view.oblique; break;
      case 'closeup': view.closeup = !view.closeup; break;
      case 'cues': hud.cues.set(!hud.cues.on); break;
      case 'book':
        book.toggle();
        held.clear();
        touch.clear();
        walkTarget = null;
        break;
      case 'reset':
        game.reset();
        held.clear();
        touch.clear();
        walkTarget = null;
        break;
    }
  };
  const keyActions: Record<string, string> = {
    '1': 'thread-upper', '2': 'thread-lower', e: 'tighten', q: 'loosen',
    f: 'flip', x: 'cut', r: 'reset', v: 'oblique', c: 'closeup', h: 'cues', b: 'book',
  };
  const direction = (key: string) =>
    key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : 0;

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Any key skips the level-4 ending sweep straight to the win card.
    if (game.state.won && !view.endingDone) {
      e.preventDefault();
      view.skipEnding();
      return;
    }
    const key = e.key.toLowerCase();
    // The collection book is modal: only B / Esc (close) reach the page while it is open.
    if (book.open) {
      if (key === 'escape' || key === 'b') {
        e.preventDefault();
        act('book');
      }
      return;
    }
    const d = direction(key);
    if (d) {
      e.preventDefault();
      held.add(d);
      return;
    }
    if (e.code === 'Space') {
      // Space on a focused button should press the button, not jump.
      if (e.target instanceof HTMLElement && e.target.closest('button')) return;
      e.preventDefault();
      if (!e.repeat) jump = true;
      return;
    }
    if (e.repeat) return;
    const action = keyActions[key];
    if (action) {
      e.preventDefault();
      act(action);
    }
  });
  window.addEventListener('keyup', (e) => held.delete(direction(e.key.toLowerCase())));
  window.addEventListener('blur', () => {
    held.clear();
    touch.clear();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((b) =>
    b.addEventListener('click', () => {
      act(b.dataset.action!);
      b.blur();
    }),
  );
  document.getElementById('oblique')!.addEventListener('click', (e) => {
    act('oblique');
    (e.currentTarget as HTMLElement).blur();
  });
  document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) => {
    const d = Number(b.dataset.move);
    b.addEventListener('pointerdown', (e) => {
      b.setPointerCapture(e.pointerId);
      touch.add(d);
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
      b.addEventListener(ev, () => touch.delete(d));
  });
  canvas.addEventListener('click', (e) => {
    if (game.state.won && !view.endingDone) {
      view.skipEnding();
      return;
    }
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const hit = view.pick(px, py);
    if (hit) {
      act(hit === 'upper' ? 'thread-upper' : 'thread-lower');
      return;
    }
    // Anywhere else: walk there (horizontal only; jumps and threading stay manual).
    const w = view.worldAt(px, py);
    if (!w || game.state.won) return;
    const B = level.bounds;
    walkTarget = { x: Math.max(B.minX, Math.min(B.maxX, w.x)), y: w.y };
    stuckTicks = 0;
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    canvas.style.cursor = view.pick(e.clientX - r.left, e.clientY - r.top) ? 'pointer' : '';
  });

  // ---------- loop (fixed-step simulation, render every frame) ----------
  let last = 0;
  let acc = 0;
  let frames = 0;
  const frame = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    acc += dt;
    while (acc >= STEP) {
      let move = Number(held.has(1) || touch.has(1)) - Number(held.has(-1) || touch.has(-1));
      if (move) walkTarget = null;
      else if (walkTarget) {
        const p = game.state.player;
        const dx = walkTarget.x - p.x;
        if (Math.abs(dx) < 0.06) walkTarget = null;
        else {
          move = Math.sign(dx);
          // Blocked by a wall, a shut door or a slack slope: give up after a moment.
          stuckTicks = Math.abs(p.vx) < 0.05 && p.grounded ? stuckTicks + 1 : 0;
          if (stuckTicks > 30) walkTarget = null;
        }
      }
      game.update(STEP, { move, jump });
      jump = false;
      acc -= STEP;
    }
    view.render(game, dt);
    hud.update();
    marker.hidden = !walkTarget;
    if (walkTarget) {
      const m = view.project(walkTarget.x, walkTarget.y, 0);
      marker.style.left = `${m.x}px`;
      marker.style.top = `${m.y}px`;
    }
    canvas.dataset.frames = String(++frames);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Exposed for automated playtests (scripts/playtest.mjs) and debugging in the console.
  (window as unknown as { __pv: unknown }).__pv = { game, view };
}

start();
