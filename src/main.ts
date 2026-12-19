import { Game } from './game/game';
import { TENSION_STEP } from './game/game';
import { oldSheetValley } from './level/oldSheetValley';
import { loadAssets } from './render/assets';
import { GameView } from './render/view';
import { Hud } from './ui/hud';

const STEP = 1 / 120;

async function start() {
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const game = new Game(oldSheetValley);
  const assets = await loadAssets();
  document.getElementById('assets')!.textContent =
    `資產｜角色：${assets.status.character}　場景：${assets.status.scene}　布料材質：${assets.status.clothTexture}`;

  let view: GameView;
  try {
    view = new GameView(canvas, oldSheetValley, assets);
  } catch (e) {
    document.getElementById('error')!.hidden = false;
    console.error(e);
    return;
  }
  view.closeup = new URLSearchParams(location.search).has('closeup');
  const hud = new Hud(game, view);

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    view.resize(r.width, r.height);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------- input ----------
  const held = new Set<number>(); // keyboard directions
  const touch = new Set<number>(); // on-screen buttons
  let jump = false;

  const act = (action: string) => {
    switch (action) {
      case 'thread-upper': game.thread('upper'); break;
      case 'thread-lower': game.thread('lower'); break;
      case 'tighten': game.adjustTension(TENSION_STEP); break;
      case 'loosen': game.adjustTension(-TENSION_STEP); break;
      case 'flip': game.flip(); break;
      case 'cut': game.cut(); break;
      case 'jump': jump = true; break;
      case 'oblique': view.oblique = !view.oblique; break;
      case 'closeup': view.closeup = !view.closeup; break;
      case 'reset':
        game.reset();
        held.clear();
        touch.clear();
        break;
    }
  };
  const keyActions: Record<string, string> = {
    '1': 'thread-upper', '2': 'thread-lower', e: 'tighten', q: 'loosen',
    f: 'flip', x: 'cut', r: 'reset', v: 'oblique', c: 'closeup',
  };
  const direction = (key: string) =>
    key === 'arrowleft' || key === 'a' ? -1 : key === 'arrowright' || key === 'd' ? 1 : 0;

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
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
    const r = canvas.getBoundingClientRect();
    const hit = view.pick(e.clientX - r.left, e.clientY - r.top);
    if (hit) act(hit === 'upper' ? 'thread-upper' : 'thread-lower');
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
      const move =
        Number(held.has(1) || touch.has(1)) - Number(held.has(-1) || touch.has(-1));
      game.update(STEP, { move, jump });
      jump = false;
      acc -= STEP;
    }
    view.render(game, dt);
    hud.update();
    canvas.dataset.frames = String(++frames);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Exposed for automated playtests (scripts/playtest.mjs) and debugging in the console.
  (window as unknown as { __pv: unknown }).__pv = { game, view };
}

start();
