import { Game } from './game/game';
import { TENSION_STEP } from './game/game';
import { exploreItems, loadProgress, setLastLevel, storageAvailable } from './game/progress';
import { applyRepaired, restore } from './game/save';
import { Book } from './ui/book';
import { CityMap, ICONS } from './ui/city';
import { LEVEL_ORDER, levelFromUrl, levelUrl, nextLevel } from './level';
import { loadAssets } from './render/assets';
import { GameView } from './render/view';
import { Hud } from './ui/hud';

const STEP = 1 / 120;

async function start() {
  // index.html adds ?fresh= when it reloaded past a stale cached page; keep the address clean.
  const url = new URL(location.href);
  // ?enter: arrived through "前往下一關" (H01 §15.7), so the actor walks in; also kept out of the address.
  const entering = url.searchParams.has('enter');
  // ?retry: 重新挑戰 a finished level from scratch instead of revisiting it mended (H01 §18.2).
  const retry = url.searchParams.has('retry');
  if (url.searchParams.has('fresh') || entering || retry) {
    url.searchParams.delete('fresh');
    url.searchParams.delete('enter');
    url.searchParams.delete('retry');
    history.replaceState(null, '', url.href);
  }
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const level = levelFromUrl(location.search);
  const game = new Game(level);
  const saved = loadProgress();
  // What earlier runs found (read-only here; the HUD records new finds).
  game.known = new Set(saved.found);
  // H01 §18.2: a finished level opens mended (revisit; R keeps it mended); an unfinished one picks up
  // its last stable checkpoint (R starts over); ?retry always starts from scratch.
  const revisit = !retry && saved.levels.includes(level.id);
  const checkpoint = !retry && !revisit ? saved.checkpoints[level.id] : undefined;
  if (revisit) {
    game.afterReset = applyRepaired;
    game.reset();
  } else if (checkpoint) {
    restore(game, checkpoint);
    game.say(`從上次停下的地方繼續：修好的機關都還在。按 R 從頭開始。${level.lines?.opening ?? ''}`);
  }
  const lastBefore = saved.lastLevel;
  setLastLevel(level.id);
  document.title = `世界從接縫打開｜${level.name}`;
  document.querySelector('header .kicker')!.textContent = level.kicker;
  // Character and cloth texture are shared; each level has its own scene (levels 2–4 also a props file).
  const assets = await loadAssets(level.id, level.usesAssetManifest, !!level.critter);
  document.getElementById('assets')!.textContent =
    `資產｜角色：${assets.status.character}　場景：${assets.status.scene}` +
    `　機關：${assets.status.props}` +
    (level.critter ? `　線團鼠：${assets.status.companion}` : '') +
    `　布料材質：${assets.status.clothTexture}`;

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
  (document.getElementById('station-art') as HTMLImageElement).src =
    import.meta.env.BASE_URL + 'assets/stations/' + ICONS[picker.selectedIndex];
  document.body.classList.toggle('debug-assets', new URLSearchParams(location.search).has('debug'));
  document.body.classList.toggle('no-bridge', !!level.noBridge);
  picker.addEventListener('change', () => location.assign(picker.value));

  // 繼續: back to the level played last time, when that is not this one.
  const resume = LEVEL_ORDER.find((l) => l.id === lastBefore);
  const continueButton = document.getElementById('continue') as HTMLButtonElement;
  if (resume && resume !== level) {
    continueButton.hidden = false;
    continueButton.textContent = `繼續：${String(LEVEL_ORDER.indexOf(resume) + 1).padStart(2, '0')} ${resume.name}`;
    continueButton.title = '回到上次玩到的關卡';
    continueButton.addEventListener('click', () => location.assign(levelUrl(resume, location.search)));
  }
  // 重新挑戰: a mended level from scratch (the save keeps everything already found).
  const retryButton = document.getElementById('retry') as HTMLButtonElement;
  retryButton.hidden = !revisit;
  retryButton.addEventListener('click', () => {
    const to = levelUrl(level, location.search);
    location.assign(to + (to.includes('?') ? '&' : '?') + 'retry');
  });
  // No storage (private mode, blocked): say so before the player relies on it.
  const noSave = document.getElementById('no-save')!;
  noSave.hidden = storageAvailable();

  const book = new Book(level);
  const city = new CityMap(level);
  let view: GameView;
  try {
    view = new GameView(canvas, level, assets);
  } catch (e) {
    document.getElementById('error')!.hidden = false;
    console.error(e);
    // No 3D: the level picker above still switches levels; keep the map and book usable too.
    document.getElementById('map-toggle')!.addEventListener('click', () => (book.toggle(false), city.toggle()));
    document.getElementById('book-toggle')!.addEventListener('click', () => (city.toggle(false), book.toggle()));
    return;
  }
  view.closeup = new URLSearchParams(location.search).has('closeup');
  if (entering) view.walkIn();
  const hud = new Hud(game, view);
  /** Book and map are modal: the game does not step while either is open. */
  const modalOpen = () => book.open || city.open;
  /** Focus before a modal opened, given back when it closes. */
  let focusBack: HTMLElement | null = null;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    view.resize(r.width, r.height);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const next = nextLevel(level);
  const nextButton = document.getElementById('next-level') as HTMLButtonElement;
  if (next) {
    nextButton.hidden = false;
    // H01 §11: chapter 1 ends at the plaza; the basket leads into chapter 2.
    nextButton.textContent = level.delivery ? `跟著布籃走：${next.name}` : `前往下一關：${next.name}`;
    // H01 §15.6: the route stitches on to the next station on the map (≈1.5 s, any key or click skips).
    nextButton.addEventListener('click', () => {
      book.toggle(false);
      city.travel(next, () => {
        const to = levelUrl(next, location.search);
        location.assign(to + (to.includes('?') ? '&' : '?') + 'enter');
      });
    });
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
      case 'map': {
        // M and B are mutually exclusive: opening one closes the other.
        const [mine, other] = action === 'book' ? [book, city] : [city, book];
        const wasOpen = modalOpen();
        other.toggle(false);
        if (!wasOpen) focusBack = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        mine.toggle();
        held.clear();
        touch.clear();
        walkTarget = null;
        jump = false;
        if (!modalOpen()) {
          (focusBack ?? canvas).focus?.();
          focusBack = null;
        }
        break;
      }
      case 'roam':
        game.roam();
        canvas.focus?.();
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
    f: 'flip', x: 'cut', r: 'reset', v: 'oblique', c: 'closeup', h: 'cues', b: 'book', m: 'map',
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
    // The book and the map are modal: only B / M / Esc reach the page while one is open.
    // Esc closes the open one; the other key switches to the other dialog.
    if (modalOpen()) {
      if (key === 'escape') {
        e.preventDefault();
        act(book.open ? 'book' : 'map');
      } else if (key === 'b' || key === 'm') {
        e.preventDefault();
        act(keyActions[key]);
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
    // The eyelet the cloth is already on: a click there (often the floor around it) walks instead.
    if (hit && hit !== game.state.anchor) {
      act(hit === 'upper' ? 'thread-upper' : 'thread-lower');
      return;
    }
    // Anywhere else: walk there (horizontal only; jumps and threading stay manual).
    const w = view.worldAt(px, py);
    if (!w || game.frozen) return;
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
  /** Level 8: the map's last stitch (08 → 01) has been shown for this win. */
  let loopShown = false;
  const frame = (now: number) => {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    // Paused under the book or map; no catch-up afterwards.
    acc = modalOpen() ? 0 : acc + dt;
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
    // Level 8 ending, not skipped: the map closes the loop back to 01, then the win card shows.
    if (!game.state.won) loopShown = false;
    else if (level.flipEnding && view.endingDone && !loopShown && !game.state.roaming) {
      loopShown = true;
      if (!view.endingSkipped) {
        book.toggle(false);
        city.closeLoop();
      }
    }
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

