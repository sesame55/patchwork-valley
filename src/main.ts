import { CATCH } from './render/basketTrail';
import { warmRiver, riverTrip } from './render/riverFold';
import { mountGate } from './render/gates';
import { Game } from './game/game';
import { TENSION_STEP } from './game/game';
import { exploreItems, loadProgress, record, saveCheckpoint, setLastLevel, setLastViewed, setQuest, storageAvailable } from './game/progress';
import { applyRepaired, capture, restore } from './game/save';
import { replayFeast, seenFeast } from './game/festival';
import { replayFinale, seenFinale } from './game/river';
import { DOORS, DoorSense, arrivalDoor, doorAhead, doorsOf, placeAtDoor, type DoorDef } from './game/doors';
import { interactionKey } from './game/game';
import { missingHint } from './game/guide';
import { Book } from './ui/book';
import { CityMap } from './ui/city';
import { ICONS } from './ui/icons';
import { LEVELS, LEVEL_ORDER, levelFromUrl, levelUrl, nextLevel } from './level';
import { fetchAhead } from './render/ahead';
import { loadAssets } from './render/assets';
import { lookFor } from './render/look';
import { QualityGuard, pixelRatio, qualityMode, type QualityStep } from './render/quality';
import { extraModels } from './render/extras';
import { loadModel } from './render/models';
import { GameView } from './render/view';
import { EXTRA_WAIT_MS, LoadingScreen, atMost } from './ui/loading';
import { arrivalLine, pullSeam, seamBetween, seamFor } from './ui/seam';
import { Hud } from './ui/hud';
import { PerfPanel } from './ui/perf';
import { STORY_SEEN, StoryCards, storyOnEntry } from './ui/story';

const STEP = 1 / 120;
/**
 * Longest real frame the simulation catches up on. 0.25 s keeps the game in real time down to 4 FPS
 * (a 0.35 s door hold stays 0.35 s), while a tab switch or long stall still can't jump the world far.
 * A step costs about 5 µs, so 30 steps in one frame are nothing next to drawing it (H01 §18.9).
 */
const MAX_FRAME = 0.25;

/** Set once the loading screen is up: what to show if start() breaks before the level is on screen. */
let onStartError: () => void = () => {};

async function start() {
  // Back or Forward can bring this page back exactly as it was left (bfcache): mid door walk-out, map
  // stitch or river film, input locked and progress out of date. Load it afresh from the save instead.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  // index.html adds ?fresh= when it reloaded past a stale cached page; keep the address clean.
  const url = new URL(location.href);
  // ?enter: arrived through "前往下一關" (H01 §15.7), so the actor walks in; also kept out of the address.
  const entering = url.searchParams.has('enter');
  // ?retry: 重新挑戰 a finished level from scratch instead of revisiting it mended (H01 §18.2).
  const retry = url.searchParams.has('retry');
  // ?from=<door id>: walked in through a door of the neighbouring level (H01 §18.2), used once.
  const fromDoor = url.searchParams.get('from');
  // ?lanterns, ?feast: 重看放河燈 or 重看縫補節 chosen in another level's book (H01 §18.64, §18.67).
  const lanterns = url.searchParams.has('lanterns');
  const feast = url.searchParams.has('feast');
  if (url.searchParams.has('fresh') || entering || retry || fromDoor !== null || lanterns || feast) {
    url.searchParams.delete('lanterns');
    url.searchParams.delete('feast');
    url.searchParams.delete('fresh');
    url.searchParams.delete('enter');
    url.searchParams.delete('retry');
    url.searchParams.delete('from');
    history.replaceState(null, '', url.href);
  }
  const canvas = document.getElementById('view') as HTMLCanvasElement;
  const level = levelFromUrl(location.search);
  const loading = new LoadingScreen(level.name);
  onStartError = () => loading.fail();
  const game = new Game(level);
  const saved = loadProgress();
  // What earlier runs found (read-only here; the HUD records new finds).
  game.known = new Set(saved.found);
  // Residents' errands carry across levels by resident id (H01 §18.11); talking stores them at once.
  game.quests = { ...saved.quests };
  game.finishedBefore = saved.levels.includes(level.id);
  game.mended = new Set(saved.levels);
  game.onQuest = (id, state) => setQuest(id, state);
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
  // Only a legal neighbour's door on a mended road counts; anything else starts at the usual spawn.
  const arrival = arrivalDoor(level.id, fromDoor, new Set(saved.levels));
  if (arrival) {
    placeAtDoor(game, arrival);
    if (revisit) game.say(arrivalLine(arrival));
    else if (!checkpoint) game.say(level.lines?.opening ?? '');
  }
  // 繼續 points at the level last actually played; opening, refreshing or browsing only sets lastViewed.
  const lastBefore = saved.lastLevel;
  setLastViewed(level.id);
  let played = false;
  const markPlayed = () => {
    if (played) return;
    played = true;
    setLastLevel(level.id);
  };
  document.title = `世界從接縫打開｜${level.name}`;
  document.querySelector('header .kicker')!.textContent = level.kicker;

  // ---------- level navigation ----------
  // One compact select instead of a row of links, so the header stays on one line (✓ done, ✦ finds).
  const picker = document.getElementById('levels') as HTMLSelectElement;
  picker.replaceChildren(); // a name put there while loading (index.html)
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
    // The name goes first when the header runs short (quilt.css); the number stays.
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = ` ${resume.name}`;
    continueButton.replaceChildren(`繼續 ${String(LEVEL_ORDER.indexOf(resume) + 1).padStart(2, '0')}`, name);
    continueButton.setAttribute('aria-label', `繼續：${resume.name}`);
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

  // Character and cloth texture are shared; each level has its own scene (levels 2–4 also a props file).
  // The optional models start downloading at the same time (H01 §18.32).
  const extras = Promise.all(extraModels(level).map(loadModel));
  const assets = await loadAssets(level.id, level.usesAssetManifest, !!level.critter);
  document.getElementById('assets')!.textContent =
    `資產｜角色：${assets.status.character}　場景：${assets.status.scene}` +
    `　機關：${assets.status.props}` +
    (level.critter ? `　線團鼠：${assets.status.companion}` : '') +
    `　布料材質：${assets.status.clothTexture}`;

  const book = new Book(level);
  const city = new CityMap(level);
  const story = new StoryCards();
  const firstEntry = storyOnEntry({
    levelParam: new URLSearchParams(location.search).has('level'),
    firstLevel: level === LEVEL_ORDER[0],
    arrival: !!arrival,
    entering,
    retry,
    storage: storageAvailable(),
    save: saved,
  });
  let view: GameView;
  try {
    view = new GameView(canvas, level, assets, lookFor(level.id, location.search));
  } catch (e) {
    document.getElementById('error')!.hidden = false;
    loading.done();
    console.error(e);
    // No 3D: the level picker above still switches levels; keep the map and book usable too.
    document.getElementById('map-toggle')!.addEventListener('click', () => (book.toggle(false), city.toggle()));
    document.getElementById('book-toggle')!.addEventListener('click', () => (city.toggle(false), book.toggle()));
    return;
  }
  // Lift the cloth on finished scenery, not greybox figures that change a moment later.
  await atMost(extras, EXTRA_WAIT_MS);
  view.closeup = new URLSearchParams(location.search).has('closeup');
  // Shadows off on a software renderer or when FPS stays low; ?quality=high|low overrides (H01 §18.9).
  const sharpen = (step: QualityStep) => view.setPixelRatio(pixelRatio(step, window.devicePixelRatio, canvas.clientWidth));
  const quality = new QualityGuard(qualityMode(location.search), view.gpu, (step) => {
    view.setShadows(step === 0);
    view.setDetail(step === 0);
    sharpen(step);
  });
  const perf = new PerfPanel(game, view, assets, quality, new URLSearchParams(location.search).has('debug'));
  if (arrival) view.walkIn(arrival.arrive, arrival.dir === 1 ? -1 : 1, true, loading.slides);
  else if (entering || retry) view.walkIn();
  // Coming on from the station before, for the first time or again from scratch: the basket comes along (H01 §18.60).
  view.basketComes = !revisit && !checkpoint && (entering || retry || !!arrival?.id.endsWith('-west'));
  const carrier = level.sorter?.carrier;
  if (view.basketComes && carrier) game.callOut(carrier.id, carrier.hello, CATCH.DROP[1]);
  const hud = new Hud(game, view);
  hud.played = () => played;
  /** Book, map and story cards are modal: the game does not step while one is open. */
  const modalOpen = () => book.open || city.open || story.open;
  const storyClosed = () => {
    record('seen', STORY_SEEN);
    canvas.focus?.();
  };
  book.onReplayStory = () => {
    book.toggle(false);
    story.show(storyClosed);
  };
  if (firstEntry) story.show(storyClosed);
  /** Focus before a modal opened, given back when it closes. */
  let focusBack: HTMLElement | null = null;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    view.resize(r.width, r.height);
    sharpen(quality.step);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const next = nextLevel(level);
  const river = level.id === 'patchwork-plaza' && next?.id === 'return-ferry';
  let onRiver = false;
  const nextButton = document.getElementById('next-level') as HTMLButtonElement;
  if (next) {
    nextButton.hidden = false;
    // H01 §11: chapter 1 ends at the plaza; the basket leads into chapter 2.
    nextButton.textContent = level.delivery ? `跟著布籃走：${next.name}` : `前往下一關：${next.name}`;
    // H01 §18.27: follow the basket at the chapter boundary, otherwise stitch the map.
    nextButton.addEventListener('click', () => {
      book.toggle(false);
      const navigate = () => {
        const to = levelUrl(next, location.search);
        location.assign(to + (to.includes('?') ? '&' : '?') + 'enter');
      };
      if (river) {
        if (onRiver) return;
        onRiver = true;
        riverTrip(assets.character, game.finishedBefore ? 'short' : 'full', navigate);
      } else city.travel(next, navigate);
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
  /**
   * Arrived through a door: a direction key still held from the last page (key repeat) must not walk
   * you back out; a fresh press or any key release unlocks it (H01 §18.2 進門先解除方向鍵). Held the way
   * you were going, it carries on once the walk-in is over (H01 §18.43).
   */
  let dirLock = !!arrival;
  let carried = false;

  // ---------- doors to neighbouring levels (H01 §18.2, 01↔02 prototype) ----------
  const finishedBase = new Set(saved.levels);
  const finishedNow = new Set([...finishedBase, level.id]);
  const finishedForDoors = () => (game.state.won ? finishedNow : finishedBase);
  const doors = new DoorSense(game, finishedForDoors);
  const updateGate = mountGate(view.scene, game, finishedForDoors);
  const doorSign = document.getElementById('door-sign')!;
  // The river film once more (H01 §18.57): on 04's win card, by the river steps in 04 and 05, and in the book.
  const replayRiver = () => {
    if (onRiver) return;
    onRiver = true;
    held.clear();
    touch.clear();
    walkTarget = null;
    jump = false;
    riverTrip(assets.character, 'replay', () => {
      onRiver = false;
      last = 0;
    });
  };
  const riverDoor = doorsOf(level.id).find((d) => d.trip === 'river' || DOORS.find((o) => o.id === d.to.door)?.trip === 'river');
  const riverButton = (parent: Element, className: string) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = '▶ 重播過場';
    b.title = '重看從廣場走到回線渡口的動畫';
    b.addEventListener('click', () => {
      b.blur();
      replayRiver();
    });
    parent.append(b);
    return b;
  };
  const riverChip = riverDoor && riverButton(document.querySelector('.view')!, 'river-replay');
  if (river) nextButton.before(riverButton(nextButton.parentElement!, ''));
  if (riverDoor || finishedBase.has('patchwork-plaza')) book.onReplayRiver = replayRiver;
  // A side story's ending again: here, or by going to its level with `mark` in the address.
  const again = (home: string, mark: string, seen: (g: Game) => boolean, play: (g: Game) => boolean) => () => {
    if (!seen(game)) return undefined;
    if (level.id !== home) {
      const to = levelUrl(LEVELS[home], location.search);
      return () => location.assign(to + (to.includes('?') ? '&' : '?') + mark);
    }
    if (!game.state.won || !game.state.roaming) return undefined;
    return () => {
      act('book');
      held.clear();
      walkTarget = null;
      play(game);
    };
  };
  book.lanterns = again('return-ferry', 'lanterns', seenFinale, replayFinale);
  book.feast = again('patchwork-plaza', 'feast', seenFeast, replayFeast);
  if (lanterns) replayFinale(game);
  if (feast) replayFeast(game);
  const focusTag = document.getElementById('focus-tag') as HTMLButtonElement;
  // Clicking the tag does what F does; its 「1/3」 end does what Tab does (the only way on a phone).
  focusTag.addEventListener('click', (e) => {
    act((e.target as HTMLElement).closest('.n') ? 'focus-next' : 'flip');
    focusTag.blur();
    canvas.focus?.();
  });
  // A station picked on the map (H01 §18.45): the same road as on foot. The cloth is pulled over the scene
  // under the map, so it is what shows when the map closes.
  city.onWalk = (to, route) => {
    const c = capture(game);
    if (c) saveCheckpoint(level.id, c);
    void fetchAhead(to.id);
    if (route.from) pullSeam(seamBetween(level.id, to.id, route.dir));
  };
  city.onArrive = (to, route) => {
    const url = levelUrl(to, location.search);
    // Over the loop into 01: in from the left, as after 「前往下一關」.
    const how = route.from ? 'from=' + encodeURIComponent(route.from) : route.dir === 1 ? 'enter' : '';
    location.assign(how ? url + (url.includes('?') ? '&' : '?') + how : url);
  };
  const leaveThrough = (d: DoorDef) => {
    const target = LEVELS[d.to.level];
    if (!target) return;
    // Save before switching: the stable checkpoint of an unfinished level (nothing moving, see save.ts).
    const c = capture(game);
    if (c) saveCheckpoint(level.id, c);
    held.clear();
    touch.clear();
    walkTarget = null;
    jump = false;
    const slid = d.trip !== 'river';
    if (slid) pullSeam(seamFor(d));
    view.doorOut(d.dir, () => {
      const to = levelUrl(target, location.search);
      const go = () => location.assign(to + (to.includes('?') ? '&' : '?') + 'from=' + encodeURIComponent(d.id));
      // 04 → 05 on foot (H01 §18.28): the same river steps as 「跟著布籃走」, full the first time (this
      // visit finished 04), short on a revisit; the game stays paused under it and leaves once.
      if (d.trip === 'river') {
        if (onRiver) return;
        onRiver = true;
        riverTrip(assets.character, game.finishedBefore ? 'short' : 'full', go);
      } else go();
    }, slid);
  };

  /** Actions that change the level (not view toggles, book or map): they count as playing it. */
  const PLAY_ACTIONS = new Set(['thread-upper', 'thread-lower', 'tighten', 'loosen', 'flip', 'cut', 'jump', 'reset']);
  /**
   * No interaction while a dialog is open or a scene plays by itself: the book or map, a door
   * walk-out or walk-in, a level's ending before its win card (H01 §18.10).
   */
  const inputBlocked = () =>
    modalOpen() || view.leaving || view.entering || (game.state.won && !game.state.roaming && !view.endingDone);
  // The door in reach is one of F's targets too (kind 'entrance'): F walks through, like walking in.
  game.extraInteractions.push(() => {
    const d = doors.near;
    if (!d) return [];
    return [
      {
        id: 'entrance',
        kind: 'entrance',
        key: d.id,
        name: d.label,
        at: { x: (d.zone.minX + d.zone.maxX) / 2, y: d.zone.y },
        label: `走進去（${d.dir === 1 ? '→' : '←'}）`,
        ready: !doors.blocked,
        reason: doors.blocked,
        distance: Math.abs(game.state.player.x - (d.zone.minX + d.zone.maxX) / 2),
        run: () => {
          if (doors.blocked || view.leaving) return false;
          leaveThrough(d);
          return true;
        },
      },
    ];
  });
  const act = (action: string) => {
    if ((action === 'flip' || action === 'focus-next') && inputBlocked()) return;
    if (game.showing && PLAY_ACTIONS.has(action) && action !== 'reset') {
      game.skipShow();
      return;
    }
    if (PLAY_ACTIONS.has(action) || action === 'flip') markPlayed();
    switch (action) {
      case 'thread-upper': game.thread('upper'); break;
      case 'thread-lower': game.thread('lower'); break;
      case 'tighten': game.adjustTension(TENSION_STEP); break;
      case 'loosen': game.adjustTension(-TENSION_STEP); break;
      case 'flip': game.interact(); break;
      case 'focus-next': game.cycleFocus(); break;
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
    // Story cards take every key while open (Esc skips; Enter, Space, → turn the page).
    if (story.open) {
      story.key(e);
      return;
    }
    // ` toggles the developer performance panel, anywhere (H01 §18.9).
    if (e.code === 'Backquote') {
      e.preventDefault();
      if (!e.repeat) perf.toggle();
      return;
    }
    // Any key skips the level-4 ending sweep straight to the win card.
    if (game.state.won && !game.state.roaming && !view.endingDone) {
      e.preventDefault();
      view.skipEnding();
      return;
    }
    if (game.showing && !modalOpen()) {
      e.preventDefault();
      if (!e.repeat) game.skipShow();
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
    // Tab: next thing in reach (only when there is more than one, so Tab still moves page focus).
    if (key === 'tab' && !e.shiftKey && game.interactions().length > 1) {
      e.preventDefault();
      if (!e.repeat) act('focus-next');
      return;
    }
    // W/↑ into the back layer or up a ladder, S/↓ back out or down, only right at one (H01 §18.13, §18.49).
    if ((level.backLayer || level.climbs) && (key === 'w' || key === 'arrowup' || key === 's' || key === 'arrowdown')) {
      e.preventDefault();
      if (!e.repeat && !inputBlocked() && game.upDown(key === 'w' || key === 'arrowup' ? 1 : -1)) {
        markPlayed();
        walkTarget = null;
        held.clear();
      }
      return;
    }
    const d = direction(key);
    if (d) {
      e.preventDefault();
      if (dirLock && e.repeat) {
        if (d === arrival?.dir) return;
        carried = true;
      } else if (!e.repeat) carried = false;
      dirLock = false;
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
  window.addEventListener('keyup', (e) => {
    dirLock = false;
    held.delete(direction(e.key.toLowerCase()));
  });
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
    if (game.state.won && !game.state.roaming && !view.endingDone) {
      view.skipEnding();
      return;
    }
    if (game.showing) {
      game.skipShow();
      return;
    }
    const r = canvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    // Eyelets are in the play plane only; in the back layer a click always walks (H01 §18.13).
    const hit = game.state.layer || game.state.layerMove ? null : view.pick(px, py);
    // The eyelet the cloth is already on: a click there (often the floor around it) walks instead.
    if (hit && hit !== game.state.anchor) {
      act(hit === 'upper' ? 'thread-upper' : 'thread-lower');
      return;
    }
    // Anywhere else: walk there (horizontal only; jumps and threading stay manual).
    const w = view.worldAt(px, py, game.state.layer ? (level.backLayer?.z ?? 0) : 0);
    if (!w || game.frozen || game.state.layerMove) return;
    const B = game.bounds;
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
    if (onRiver) { requestAnimationFrame(frame); return; }
    if (river && game.state.won && !game.finishedBefore) warmRiver();
    const real = last ? (now - last) / 1000 : 0;
    const dt = Math.min(MAX_FRAME, real);
    last = now;
    // Paused under the book or map; no catch-up afterwards.
    acc = modalOpen() ? 0 : acc + dt;
    while (acc >= STEP) {
      let move = Number(held.has(1) || touch.has(1)) - Number(held.has(-1) || touch.has(-1));
      if (!view.entering) carried = false;
      if (carried) move = 0;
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
      if (move || jump) markPlayed();
      // A door walk-out is under way: no more input.
      if (view.leaving) {
        move = 0;
        jump = false;
      } else {
        const out = doors.step(STEP, move);
        if (out) leaveThrough(out);
      }
      game.update(STEP, { move, jump });
      jump = false;
      acc -= STEP;
    }
    // The selected interaction: ring on the floor and a tag with its name and action.
    const focus = inputBlocked() ? undefined : game.focus;
    view.showFocus(focus ? focus.at : null, focus?.ready);
    focusTag.hidden = !focus;
    if (focus) {
      const all = game.interactions();
      const i = all.findIndex((x) => interactionKey(x) === interactionKey(focus));
      const what = focus.ready ? `<span class="k">F</span>${focus.label}` : missingHint(game, focus) || focus.reason;
      const html = `<b>${focus.name}</b>｜${what}` + (all.length > 1 ? `<span class="n"><span class="k">Tab</span><span class="t">換</span>${i + 1}/${all.length}</span>` : '');
      if (focusTag.innerHTML !== html) focusTag.innerHTML = html;
      focusTag.classList.toggle('blocked', !focus.ready);
      // Just under the floor line at the thing, clear of the hint labels and speech above; kept on screen.
      const at = view.project(focus.at.x, focus.at.y, focus.at.z ?? 0);
      const half = focusTag.offsetWidth / 2 + 6;
      focusTag.style.left = `${Math.max(half, Math.min(canvas.clientWidth - half, at.x))}px`;
      focusTag.style.top = `${Math.min(canvas.clientHeight - focusTag.offsetHeight - 6, at.y + 10)}px`;
    }
    // The door sign: where it leads, or what still stops you (the tag says it when the door is selected).
    updateGate?.(inputBlocked());
    const near = doors.near;
    doorSign.hidden = !near || view.leaving || focus?.id === 'entrance';
    if (near && !view.leaving) {
      const arrow = near.dir === 1 ? '→' : '←';
      const text = doors.blocked ? `${near.label}（${doors.blocked}）` : near.dir === 1 ? `${near.label} ${arrow}` : `${arrow} ${near.label}`;
      if (doorSign.textContent !== text) doorSign.textContent = text;
      doorSign.classList.toggle('blocked', !!doors.blocked);
      const at = view.project(near.sign.x, near.sign.y, 0);
      doorSign.style.left = `${at.x}px`;
      doorSign.style.top = `${at.y}px`;
    }
    if (riverChip && riverDoor)
      riverChip.hidden = view.leaving || (river && !game.finished) || !!game.state.layer || Math.abs(game.state.player.x - riverDoor.sign.x) > 3.2;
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
    quality.frame(real);
    perf.frame(real * 1000, now);
    canvas.dataset.frames = String(++frames);
    // The first frame compiles the shaders: lift the cloth after it.
    // Get the next station ready: at a first clear the one the win card leads to, later the one walked to.
    const { won, roaming } = game.state;
    const ahead = won && !roaming ? (next ?? LEVEL_ORDER[0]).id : doorAhead(game, finishedForDoors())?.to.level;
    if (ahead) void fetchAhead(ahead);
    if (frames === 1) loading.settle();
    if (frames === 2) loading.done();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Exposed for automated playtests (scripts/playtest.mjs) and debugging in the console.
  (window as unknown as { __pv: unknown }).__pv = { game, view, perf, quality };
}

start().catch((e) => {
  console.error(e);
  onStartError();
});

