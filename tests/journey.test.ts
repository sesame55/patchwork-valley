import { describe, expect, it } from 'vitest';
import { Game, TENSION_STEP } from '../src/game/game';
import { guidance } from '../src/game/guide';
import { applyRepaired } from '../src/game/save';
import { placeAtDoor, arrivalDoor } from '../src/game/doors';
import { LEVELS, LEVEL_ORDER } from '../src/level';
import { dropPad, padSide } from '../src/game/reel';
import { SPOTS } from '../src/game/river';

/*
 * The whole road by input alone (H01 §18.68): each level's first clear, then the errands of a revisit,
 * the way the goal panel tells it. Steps: `a`/`d` walk until stuck, `d:X` until x, `d~文字` until something
 * by that name is in reach (then selected), `1 2 e q x f w s` the keys, `ja` a hop left, `.` one second.
 */
const DT = 1 / 120;
const done = new Set(LEVEL_ORDER.map((l) => l.id));
type Quests = Game['quests'];

function open(id: string, quests: Quests = {}, from?: string): Game {
  const g = new Game(LEVELS[id]);
  if (from) {
    g.quests = quests;
    g.mended = done;
    g.finishedBefore = true;
    g.onQuest = (k, v) => (quests[k] = v);
    g.afterReset = applyRepaired;
    g.reset();
    placeAtDoor(g, arrivalDoor(id, from, done)!);
  }
  return g;
}

function play(g: Game, steps: string): Game {
  const p = () => g.state.player;
  const run = (seconds: number, move = 0, jump = false) => {
    for (let i = 0; i < seconds * 120; i++) g.update(DT, { move, jump: jump && !i });
  };
  const find = (text: string) => g.interactions().find((i) => (i.name + i.label).includes(text));
  const walk = (dir: number, to: number, text = '') => {
    let best = p().x;
    const won = g.state.won;
    for (let i = 0, still = 0; i < 120 * 25 && still < 200; i++) {
      if ((p().x - to) * dir >= 0 || (text && find(text)) || g.state.won !== won) break;
      g.update(DT, { move: dir, jump: false });
      still = (p().x - best) * dir > 0.01 ? ((best = p().x), 0) : still + 1;
    }
    run(0.3);
    if (!text) return;
    const it = find(text);
    if (!it) throw new Error(`${g.level.id}: 「${text}」 not in reach at x ${p().x.toFixed(2)}; goal: ${guidance(g).text}`);
    g.setFocus(it);
  };
  for (const step of steps.trim().split(/\s+/)) {
    const [, key, to, text] = /^([ad])(?::(-?[\d.]+)|~(.+))?$/.exec(step) ?? [];
    if (key) walk(key === 'd' ? 1 : -1, to ? Number(to) : key === 'd' ? Infinity : -Infinity, text);
    else if (step === '1' || step === '2') g.thread(step === '1' ? 'upper' : 'lower'), run(0.7);
    else if (step === 'e' || step === 'q') g.adjustTension(step === 'e' ? TENSION_STEP : -TENSION_STEP), run(0.6);
    else if (step === 'x') g.cut(), run(0.8);
    else if (step === 'f') g.interact(), run(0.5);
    else if (step === 'w' || step === 's') g.upDown(step === 'w' ? 1 : -1), run(1.3);
    else if (step === 'ja') run(0.75, -1, true), run(0.3);
    else if (step === '.') run(1);
    else throw new Error(`unknown step ${step}`);
  }
  return g;
}

describe('the whole road, by input alone', () => {
  const FIRST: Record<string, string> = {
    'old-sheet-valley': '1 e e d:2.2 f . x a:0 a 2 d a:-4 1 d',
    'patch-shop': '1 e e d~止回 f d~覆布 f x a:1.5 2 d~門栓 f e e . . d',
    'laundry-lane': 'd:-3 d~樣板 f a:-3 1 e e d~床單 f a:-3 2 d~墊 f . d',
    'patchwork-plaza': '1 e e d~止回扣 f d~掛布 f d~收件 f 2 a:0.45 d a~承托 f . . . a:-4 1 d~領收 . . . . . . f',
    'return-ferry': 'd~拉柄 f a:-3.8 e e a~止回 f x . d:-2.4 . d:-0.5 f . . . . d~交 f',
    'bellows-dyehouse': '1 e e d~拉桿 f a:-4 a~拉柄 f d~導柱 f d:-2.8 e e a~止回 f x d~內襯 f 2 a:1 d a:-2.3 f . .',
    'inverted-post': '1 e e d~止回扣 f x a:1 d~拉柄 f d:2.6 e a~止回 f x a:-3 1 d~籃 f . . . x a:1 d',
    'quilt-reverse':
      '2 d a~布頭 f d~掛上 f d:-0.95 1 e e a~止回 f x a:-3 1 e e e d~掛上 f a~導柱 f a:0.85 2 1 e e d~止回 f x a~掛上 f d:0.3 e . . . . . x .',
  };
  for (const [id, steps] of Object.entries(FIRST))
    it(`${id}: a first clear as the goals say`, () => {
      expect(play(open(id), steps).state.won).toBe(true);
    });

  it('the postman’s shift, the river and the quilt, one after the other', () => {
    const q: Quests = Object.fromEntries(['letter-blue', 'letter-three', 'letter-home', 'valley-kid', 'shop-patcher'].map((k) => [k, 'done']));
    q['post-carrier'] = 'met';
    play(open('inverted-post', q, 'reverse-west'), 'a~叫他 f 1 d~寄出 f . . . x a:1 d~收信 f a~解開 f a~掛上 f a:-1 e d~扣住 f x a:-0.3 w a~07 a~每天送信 f d~05 d~數籃子 f d:4.65 s a~寄出 f . . . . a~收信 f d~走進 w a~02 a~頂針 f a~03 a~巷子後面 f a:-0.3 s a~叫他 f');
    expect(q.stray).toBe('done');

    const river = play(open('return-ferry', q, 'dye-west'), `a~梯子 w ja f a:0.6 ja f a d:-0.8 f . . f . f`);
    for (const s of SPOTS) expect(q[`stray-at-${s.id}`], s.id).toBe('done');
    expect(river.state.river.finale).toBeGreaterThanOrEqual(0);
    expect(q['stray-blank']).toBe('done');

    play(
      open('patchwork-plaza', q, 'ferry-west'),
      'd~老裁縫 f 2 a:0.45 d:5.3 f a:4.3 f d:5.3 f f a:3 f d:5.3 f f f a:4.95 f d:5.3 f f f f a:3.65 f q . d:5.3 f a:4.3 f d:5.3 f a:3 f d:5.3 f a:3.65 f d:5.3 f a:4.95 f . . .',
    );
    expect(q.festival).toBe('done');
  });
});

describe('what the playthrough put right', () => {
  const goal = (g: Game) => guidance(g).text;

  it('08: the ramp starts on the right, and the way down to the pads is the cloth', () => {
    const g = play(open('quilt-reverse'), '2');
    expect(goal(g)).toContain('先往右走到坡道的低端');
    play(g, 'd a~布頭 f d~掛上 f');
    expect(goal(g)).toContain('腳印記號上，按 1');
    // The footprints lie on the cloth over the pad; standing on them, 1 is the way down (H01 §18.69).
    const drop = dropPad(g)!;
    expect([drop.x, drop.over]).toEqual([-0.95, false]);
    play(g, 'd:-0.95');
    expect(dropPad(g)!.over).toBe(true);
    expect(guidance(g).hint).toBe('白墊在正下方：按 1');
    play(g, '1 1');
    expect(padSide(g)).toBe(1);
    expect(dropPad(g)).toBeNull();
    // The right half: only once the line is round the post.
    play(g, 'e e a~止回 f x a:-3 1 e e e d~掛上 f');
    expect(dropPad(g)).toBeNull();
    play(g, 'a~導柱 f a:0.85');
    expect(dropPad(g)!.x).toBeCloseTo(0.85);
    expect(dropPad(g)!.over).toBe(true);
    expect(guidance(g).hint).toBe('白墊在正下方：按 2 再按 1');
  });

  it('07: the ramp hangs over the handle; the goal says to take it down', () => {
    const g = play(open('inverted-post'), '1 e e d~止回扣 f a:-4 2 d:3 a:0.6');
    expect(g.interactions().some((i) => i.id === 'hook')).toBe(false);
    expect(goal(g)).toContain('先按 X');
    play(g, 'x');
    expect(g.interactions().some((i) => i.id === 'hook')).toBe(true);
    expect(goal(g)).not.toContain('先按 X');
  });

  it('04: from the top the ramp is the way down to the yard', () => {
    const q: Quests = Object.fromEntries(['letter-blue', 'letter-three'].map((k) => [k, 'done']));
    q.festival = 'met';
    const g = open('patchwork-plaza', q, 'ferry-west');
    expect(goal(g)).toContain('按 2');
    play(g, '2 a:0.45 d:3');
    expect(g.region()).toBe('yard');
  });

  it('carried letters come first in the goal, before what is still to be found', () => {
    const g = open('patch-shop', { 'letter-blue': 'met', 'post-carrier': 'met' }, 'lane-west');
    expect(goal(g).startsWith('身上有 1 封信')).toBe(true);
    expect(goal(g)).toContain('按 M 開地圖');
    expect(goal(g).length).toBeLessThan(100);
    g.quests['letter-blue'] = 'done';
    g.quests['letter-three'] = 'met';
    expect(goal(g)).not.toContain('按 M 開地圖');
  });

  it('05: after going on without the blank boat, the next stop offers the boat again', () => {
    const q: Quests = { stray: 'done', 'stray-blank': 'met' };
    for (const s of SPOTS) q[`stray-at-${s.id}`] = 'done';
    for (const l of ['indigo', 'bridge', 'button']) q[`stray-${l}`] = 'done';
    const g = play(open('return-ferry', q, 'plaza-east'), 'd:-0.8 a:-0.8 f . .');
    g.cycleFocus();
    expect(g.focus?.key).toBe('raft:go');
    play(g, 'f . . . f . .');
    expect(g.focus?.key).toBe('raft:blank');
  });
});
