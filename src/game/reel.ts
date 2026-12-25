import type { Solid, Vec2 } from '../level/types';
import type { Game, Interaction } from './game';
import { raftStop } from './river';

/**
 * 身線 and the level-5 ferry (H01 §10–11). Pure game logic: the render folder only reads the state.
 *
 * State lives in `game.state.reel` / `game.state.ferry`:
 *  - reel.teeth is the target tooth (int), reel.anim follows it at toothSeconds per tooth;
 *  - the raft centre follows reel.anim (xs[0] far bank → xs[last] near bank) unless it is riding.
 */

/** Height of the line's exit point above the feet (腰側出線口). */
export const WAIST = 0.42;
/** Rails stand on the raft edges while it rides, so the player can't jump off mid-river. */
const RAIL = 0.04;
const RAIL_HEIGHT = 0.8;

export function waist(g: Game): Vec2 {
  const p = g.state.player;
  return { x: p.x, y: p.y + WAIST };
}

/** The line's path in side-view XY: handle → (guide post) → waist. */
export function linePoints(g: Game, at: Vec2 = waist(g), wrapped = g.state.reel.wrapped): Vec2[] {
  const R = g.reelDef;
  if (!R) return [];
  return wrapped && R.post ? [R.handleAt, R.post.at, at] : [R.handleAt, at];
}

/** Side-view XY length of the line along its path (H01 §10: Z offsets and sag don't count). */
export function lineLength(g: Game, at: Vec2 = waist(g)): number {
  const pts = linePoints(g, at);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return len;
}

/** Where segment a→b first enters the box, or null (Liang–Barsky clip). */
function hitBox(a: Vec2, b: Vec2, box: { minX: number; maxX: number; minY: number; maxY: number }): Vec2 | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  if (
    clip(-dx, a.x - box.minX) &&
    clip(dx, box.maxX - a.x) &&
    clip(-dy, a.y - box.minY) &&
    clip(dy, box.maxY - a.y) &&
    t1 - t0 > 1e-4
  )
    return { x: a.x + dx * t0, y: a.y + dy * t0 };
  return null;
}

/**
 * Level 6: where the hooked line scrapes a block (擋線區), or null when it runs clear.
 * `wrapped` lets the post check ask about the straight line before unwrapping.
 */
export function lineSnag(g: Game, wrapped = g.state.reel.wrapped): (Vec2 & { name: string }) | null {
  const R = g.reelDef;
  if (!R?.blocks || !g.state.reel.hooked) return null;
  const pts = linePoints(g, waist(g), wrapped);
  for (let i = 1; i < pts.length; i++)
    for (const b of R.blocks) {
      const hit = hitBox(pts[i - 1], pts[i], b);
      if (hit) return { ...hit, name: b.name };
    }
  return null;
}

/** Which pad the player stands on: 1 = `pad`, −1 = `padBack` (level 7), 0 = neither. */
export function padSide(g: Game): 1 | -1 | 0 {
  const R = g.reelDef;
  const p = g.state.player;
  if (!R || !p.grounded || p.onCloth) return 0;
  const on = (pad: { minX: number; maxX: number; y: number }) =>
    Math.abs(p.y - pad.y) < 0.05 && p.x >= pad.minX && p.x <= pad.maxX;
  if (on(R.pad)) return 1;
  if (R.padBack && on(R.padBack)) return -1;
  return 0;
}

export function onPad(g: Game): boolean {
  return padSide(g) !== 0;
}

/**
 * Level 8, line in hand and the pad still to be reached: the way down is to let go of the cloth right
 * over it. The pad's middle, and whether the player stands over it (H01 §18.69).
 */
export function dropPad(g: Game): { x: number; y: number; over: boolean } | null {
  const R = g.reelDef;
  const s = g.state;
  const r = s.reel;
  if (!g.level.reelStages || !R || !r.hooked || r.latched || r.teeth || s.won || s.anchor === 'hang' || !g.settled) return null;
  if (R.post && !r.wrapped) return null;
  const p = s.player;
  // On the ground beside the pad it is a plain walk; the bank is level with the bridge.
  if (!p.onCloth && p.y < R.pad.y + 1) return null;
  return { x: (R.pad.minX + R.pad.maxX) / 2, y: R.pad.y, over: p.onCloth && p.x > R.pad.minX && p.x < R.pad.maxX };
}

/** The reel has reached its target tooth (no tooth in progress). */
export function settled(g: Game): boolean {
  const r = g.state.reel;
  return Math.abs(r.anim - r.teeth) < 1e-3;
}

export function raftDocked(g: Game, side: 'near' | 'far'): boolean {
  const F = g.level.ferry;
  const f = g.state.ferry;
  if (!F || f.riding) return false;
  const x = side === 'far' ? F.xs[0] : F.xs[F.xs.length - 1];
  return Math.abs(f.raftX - x) < 0.01;
}

/** Raft centre for a (fractional) tooth position. */
function raftAt(g: Game, tooth: number): number {
  const xs = g.level.ferry!.xs;
  const i = Math.min(xs.length - 2, Math.max(0, Math.floor(tooth)));
  const t = Math.min(1, Math.max(0, tooth - i));
  return xs[i] + (xs[i + 1] - xs[i]) * t;
}

/** The raft as ground, plus its rails while riding. */
export function raftGround(g: Game): Solid[] {
  const F = g.level.ferry;
  if (!F) return [];
  const x = g.state.ferry.raftX;
  const h = F.width / 2;
  return [{ minX: x - h, maxX: x + h, top: F.top, bottom: F.top - F.thickness, region: 'raft', style: 'wood' }];
}

export function raftWalls(g: Game): Solid[] {
  const F = g.level.ferry;
  const f = g.state.ferry;
  if (!F) return [];
  const out: Solid[] = [];
  if (!gateOpen(g)) out.push(F.gate);
  if (f.riding) {
    const x = f.raftX;
    const h = F.width / 2;
    for (const e of [x - h, x + h])
      out.push({ minX: e - RAIL, maxX: e + RAIL, top: F.top + RAIL_HEIGHT, bottom: F.top, style: 'wall' });
  }
  return out;
}

/** Near-bank short gate: open only while the raft is docked there, latched and still. */
export function gateOpen(g: Game): boolean {
  return raftDocked(g, 'near') && g.state.reel.latched;
}

// ---------- actions ----------

export function reelInteractions(g: Game): Interaction[] {
  const s = g.state;
  const R = g.reelDef;
  const F = g.level.ferry;
  const p = s.player;
  const out: Interaction[] = [];
  if (!R) return out;
  const near = (x: number, y: number, r: number) =>
    p.grounded && !p.onCloth && Math.abs(p.y - y) < 0.1 && Math.abs(p.x - x) <= r;

  if (!s.reel.hooked && (!R.needs || s.toggles[R.needs]) && near(R.handle.x, R.handle.y, R.handle.radius)) {
    out.push({
      id: 'hook', kind: 'bodyLine', name: '拉柄', at: { x: R.handle.x, y: R.handle.y },
      label: '掛上身線', ready: true, reason: '', distance: Math.abs(p.x - R.handle.x) + 0.05,
    });
  }
  const P = R.post;
  // Once the level is won the post only matters with the line in hand: no 「先掛上身線」 on a revisit.
  if (P && (s.reel.hooked || !s.won) && (!P.needs || s.toggles[P.needs]) && near(P.spot.x, P.spot.y, P.spot.radius)) {
    const wrapped = s.reel.wrapped;
    const straightBlocked = wrapped && !!lineSnag(g, false);
    out.push({
      id: 'post',
      kind: 'bodyLine',
      name: '導柱',
      at: { x: P.spot.x, y: P.spot.y },
      label: wrapped ? '從導柱解開身線' : '把身線繞上導柱',
      ready: s.reel.hooked && !straightBlocked,
      reason: !s.reel.hooked
        ? '導柱是用來繞身線的。先到拉柄旁按 F 掛上身線。'
        : '解開後，直線會穿過缸沿。保持繞柱，往回退一點再解。',
      distance: Math.abs(p.x - P.spot.x),
    });
  }
  if (!R.finale && near(R.check.x, R.check.y, R.check.radius)) {
    const latched = s.reel.latched;
    // Level 7: never let go of the disc while the basket is on its way.
    const moving = s.sorter.basket === 'loop' || s.sorter.basket === 'down' || s.sorter.practice >= 0;
    const ready = latched ? !s.ferry.riding && !moving : Math.abs(s.reel.teeth) >= R.teeth && settled(g);
    out.push({
      id: 'reelCheck',
      kind: 'mechanism',
      name: '止回扣',
      at: { x: R.check.x, y: R.check.y },
      label: latched ? '解開止回扣' : '扣住止回扣',
      ready,
      reason: latched
        ? '布籃還在分揀盤上，等它停下來再解扣。'
        : R.padBack
          ? `${R.texts?.notReady ?? '分揀盤還在中間'}。站上左右任一塊腳墊按 E。`
          : `${R.texts?.notReady ?? '渡筏還沒靠岸'}（${s.reel.teeth}/${R.teeth} 齒）。站上白針腳墊按 E 再拉。`,
      // H01 §10: the current task's latch wins over the handle when both are in reach.
      distance: Math.abs(p.x - R.check.x) - 0.05,
    });
  }
  if (F) {
    const region = g.region();
    if (region === 'raft' && !s.ferry.riding && (raftDocked(g, 'near') || raftDocked(g, 'far'))) {
      out.push({
        id: 'winder',
        kind: 'mechanism',
        name: '筏上發條',
        at: { x: s.ferry.raftX, y: p.y },
        label: raftDocked(g, 'near') ? '轉動發條，渡河' : '轉動發條，回左岸',
        ready: !s.reel.hooked,
        reason: '身線還掛著，渡筏走不了。先按 X 收回身線。',
        distance: Math.abs(p.x - s.ferry.raftX),
      });
    }
    for (const far of [false, true]) {
      const at = far ? F.bellFar : F.bell;
      const here = raftDocked(g, far ? 'far' : 'near');
      // The far bell only speaks up when there is something to call: a first clear walks past it.
      if (!near(at.x, at.y, at.radius) || (far && here)) continue;
      out.push({
        id: far ? 'bellFar' : 'bell',
        kind: 'mechanism',
        name: '召回鈴',
        at: { x: at.x, y: at.y },
        label: far ? '搖鈴叫渡筏過來' : '搖鈴召回渡筏',
        ready: !here && !s.ferry.riding && s.ferry.basket !== 'bank' && !s.reel.hooked,
        reason: s.ferry.riding
          ? '渡筏正在河上。'
          : here
            ? '渡筏已經靠在岸邊。'
            : s.ferry.basket === 'bank'
              ? '渡筏還沒出過航，對岸沒人聽得到鈴。先用身線把它拉過來。'
              : '先按 X 收回身線，再搖鈴。',
        distance: Math.abs(p.x - at.x),
      });
    }
  }
  return out;
}

/** Readiness of a toggle that depends on the reel or the ferry (rubbing board, handover). */
export function toggleReady(
  g: Game,
  t: {
    readyAtTooth?: number;
    handover?: boolean;
    needsAnchor?: 'upper' | 'lower' | 'hang';
    needsState?: 'rackUp' | 'latched' | 'flipped' | 'unlocked' | 'lifted' | 'reelLatched';
    needsStage?: number;
  },
): boolean {
  const s = g.state;
  if (t.needsStage !== undefined && s.stage < t.needsStage) return false;
  // Exploration finds revealed by a mechanism (level 2 on).
  if (t.needsState === 'rackUp' && !(s.latched || s.rack > 0.95)) return false;
  if (t.needsState === 'latched' && !s.latched) return false;
  if (t.needsState === 'flipped' && !s.flipped) return false;
  if (t.needsState === 'unlocked' && !s.unlocked) return false;
  if (t.needsState === 'lifted' && !(s.anchor !== 'hang' && g.settled)) return false;
  if (t.needsState === 'reelLatched' && !s.reel.latched) return false;
  // Level 6: the basket goes down only on a finished ramp (settled, not slack).
  if (t.needsAnchor && !(s.anchor === t.needsAnchor && g.settled && !g.slack)) return false;
  if (t.readyAtTooth !== undefined && !(s.reel.teeth === t.readyAtTooth && settled(g) && !s.ferry.riding)) return false;
  if (t.handover && !(s.ferry.basket === 'raft' && raftDocked(g, 'far'))) return false;
  return true;
}

export function reelAct(g: Game, it: Interaction): boolean {
  const s = g.state;
  switch (it.id) {
    case 'hook':
      s.reel.hooked = true;
      s.reel.wrapped = false;
      g.say(g.reelDef!.texts?.hook ?? '從腹側挑出紅線頭，掛上木梭拉柄。往左退到白針腳墊上，按 E 拉線。');
      return true;
    case 'post':
      s.reel.wrapped = !s.reel.wrapped;
      g.say(
        s.reel.wrapped
          ? g.reelDef!.texts?.wrap ?? '把紅線掛進導柱頂的槽裡，線從上方繞過去了。'
          : g.reelDef!.texts?.unwrap ?? '從導柱解開紅線，線直直拉回拉柄。',
      );
      return true;
    case 'reelCheck':
      if (s.reel.latched) {
        s.reel.latched = false;
        if (!s.reel.hooked) {
          s.reel.teeth = 0;
          g.say(`解開止回扣。${g.reelDef!.texts?.fallBack ?? '沒有身線拉著，渡筏退回對岸。'}`);
        } else g.say('解開止回扣。站上腳墊用 E／Q 調整。');
        return true;
      }
      s.reel.latched = true;
      if (g.level.ferry && s.ferry.basket === 'bank') s.ferry.basket = 'raft';
      g.say(g.reelDef!.texts?.latch ?? '喀！止回扣咬住木齒。短閘打開，布籃滑上渡筏。');
      return true;
    case 'winder': {
      const F = g.level.ferry!;
      const toFar = raftDocked(g, 'near');
      const cargo = s.ferry.basket === 'raft' ? '和布籃' : '';
      s.ferry.riding = toFar ? 1 : -1;
      s.ferry.target = toFar ? F.xs[0] : F.xs[F.xs.length - 1];
      s.reel.latched = false;
      g.say(
        toFar
          ? `轉動筏上發條。短閘關上，渡筏載著你${cargo}往對岸去。`
          : `轉動發條，渡筏載著你${cargo}回左岸。`,
      );
      return true;
    }
    case 'bell':
    case 'bellFar': {
      const F = g.level.ferry!;
      const far = it.id === 'bellFar';
      s.ferry.riding = far ? 1 : -1;
      s.ferry.target = far ? F.xs[0] : F.xs[F.xs.length - 1];
      s.ferry.bellRung = s.time;
      s.ferry.bellFar = far;
      s.reel.latched = false;
      g.say(far ? '噹噹！渡筏聽見鈴聲，從左岸划過來接你。' : '噹噹！渡筏聽見鈴聲，自己划回左岸。');
      return true;
    }
    default:
      return false;
  }
}

/** E/Q with the line hooked: one tooth per press, only on the pad, never against the latch. */
export function reelPull(g: Game, delta: number, queued = false): boolean {
  const s = g.state;
  const R = g.reelDef!;
  /**
   * A queued press (made while the last tooth moved) that only meets the tooth limit says nothing:
   * the first tooth's line stays up (H01 §18.24 item 1). Pressed on its own, the limit still answers.
   */
  const atLimit = (text: string) => {
    if (!queued) g.say(text);
    return false;
  };
  if (s.ferry.riding) {
    g.say('渡筏正在河上，等它靠岸。');
    return false;
  }
  if (!onPad(g)) {
    const p = s.player;
    const bridgeNote = g.level.noBridge ? '' : '要收放布橋，先按 X 收回身線。';
    if (R.padBack && delta < 0 && s.reel.teeth !== 0 && !s.reel.latched) {
      // Easing back toward the middle works from anywhere, like letting go of the line a little.
    } else {
      g.say(
        (R.padBack
          ? '站上分揀盤左邊或右邊的腳墊，才拉得動：左邊轉向上層，右邊轉向下層。'
          : p.x > R.pad.maxX
            ? '往左退到白針腳墊上，才拉得動。'
            : '站回白針腳墊上，才拉得動。') + bridgeNote,
      );
      return false;
    }
  }
  if (!settled(g)) {
    // A tooth is still moving: keep one press and pull it as soon as this tooth lands, so a quick
    // double press counts twice. Further presses during the same tooth are dropped.
    g.reelQueued = delta;
    return false;
  }
  const snag = lineSnag(g);
  if (snag) {
    g.say(`線擦到${snag.name}（紅點處），拉不動。${snagAdvice(g)}`);
    return false;
  }
  if (R.padBack) return reelPullTwoSided(g, delta, atLimit);
  const T = R.texts;
  if (delta > 0) {
    if (R.finale && s.reel.teeth >= R.teeth) {
      g.say(s.sew >= 1 ? R.finale.sewn : R.finale.sewing);
      return false;
    }
    if (s.reel.teeth >= R.teeth)
      return atLimit(s.reel.latched ? '已經扣住了。' : T ? T.full : '渡筏靠岸了。到腳墊左邊的止回扣按 F 扣住。');
    s.reel.teeth++;
    s.player.lean = 1;
    if (T) g.say(T.teeth[s.reel.teeth - 1] ?? '');
    else if (s.reel.teeth >= R.teeth) g.say('第二格，喀。渡筏靠岸了。到腳墊左邊的止回扣按 F 扣住。');
    else
      g.say(
        '喀，木齒落進第一格，渡筏滑到河中央。' +
          (g.toggle('ripple') && !s.toggles.ripple ? '對岸的檢修窗對齊了，腳墊旁伸出一塊拓印板。' : ''),
      );
    return true;
  }
  if (s.reel.latched) {
    g.say('扣住時不能逆拉。要調整，先在止回扣按 F 解扣。');
    return false;
  }
  if (s.reel.teeth <= 0) return atLimit(T ? '已經退到底了。' : '渡筏已經在對岸了。');
  s.reel.teeth--;
  if (R.finale) s.sew = 0; // the residents stop when the red line slackens
  if (T) g.say(T.back[s.reel.teeth] ?? '');
  else g.say(s.reel.teeth === 0 ? '退回一格，渡筏回到對岸。' : '退回一格，渡筏停在河中央。');
  return true;
}

/** Level 7: E pulls toward the pad's own side, Q eases one tooth back toward the middle. */
function reelPullTwoSided(g: Game, delta: number, atLimit: (text: string) => boolean): boolean {
  const s = g.state;
  const R = g.reelDef!;
  const S = R.texts?.sides;
  if (s.reel.latched) {
    g.say('分揀盤扣住了，拉不動。要換邊，先在止回扣按 F 解扣。');
    return false;
  }
  if (delta > 0) {
    const side = padSide(g);
    if (s.reel.teeth * side < 0) {
      g.say(S?.switchFirst ?? '盤子轉向另一邊了。先按 Q 退回中間，再換這邊拉。');
      return false;
    }
    if (Math.abs(s.reel.teeth) >= R.teeth) return atLimit(R.texts?.full ?? '拉到底了。到止回扣按 F 扣住。');
    s.reel.teeth += side;
    s.player.lean = 1;
    g.say((side < 0 ? S?.back : S?.front) ?? '');
    return true;
  }
  if (s.reel.teeth === 0) return atLimit('分揀盤已經在中間了。');
  s.reel.teeth -= Math.sign(s.reel.teeth);
  g.say(s.reel.teeth === 0 ? (S?.middle ?? '退回中間。') : '');
  return true;
}

/**
 * What to do about a snagged line. The guide post may still be hidden (level 6: behind the baffle,
 * pulled from the right platform), so only point at the post once it can be seen. guide.ts uses the
 * same text, so the E message and the goal panel always agree.
 */
export function snagAdvice(g: Game): string {
  const P = g.reelDef?.post;
  if (!P) return '換個位置再拉。';
  if (P.needs && !g.state.toggles[P.needs]) {
    const t = g.toggle(P.needs);
    return `缸邊的導柱被${t?.name ?? '擋板'}遮住了：先按 X 收回身線，搭橋到右高台${t?.label ?? '拉下拉桿'}。`;
  }
  return g.level.id === 'quilt-reverse' ? '回到右岸邊緣的導柱旁按 F 繞線。' : '到缸左側的導柱旁按 F 繞線。';
}

/** X with the line hooked: wind it back. Unlatched mechanisms return to tooth 0. */
export function reelRetract(g: Game, why?: string): boolean {
  const s = g.state;
  if (!s.reel.hooked) return false;
  const R = g.reelDef;
  const stages = g.level.reelStages;
  // Level 8 last stage: once the white line is sewn, winding back leaves a path that holds by itself.
  if (R?.finale) {
    s.reel.hooked = false;
    s.reel.wrapped = false;
    if (s.sew >= 1) {
      s.stage = stages ? stages.length : s.stage + 1;
      s.won = true;
      s.player.vx = 0;
      g.say(g.level.lines?.win ?? '紅線收回腰側，白線自己撐住了。');
    } else {
      s.reel.teeth = 0;
      s.sew = 0;
      g.say(R.finale.early);
    }
    return true;
  }
  // Level 8 stages: a latched stage stays put once the line is wound back; the next stage begins.
  if (stages && s.reel.latched && s.stage < stages.length - 1) {
    s.stageTeeth[s.stage] = s.reel.teeth;
    s.stage++;
    s.reel = { hooked: false, teeth: 0, anim: 0, latched: false, wrapped: false };
    g.say((why ?? '紅線從手套間滑回腰側。') + (R?.texts?.retractKeep ?? ''));
    return true;
  }
  s.reel.hooked = false;
  s.reel.wrapped = false;
  const back = !s.reel.latched && s.reel.teeth > 0;
  if (!s.reel.latched) s.reel.teeth = 0;
  const T = g.reelDef?.texts;
  g.say(
    (why ?? '紅線從手套間滑回腰側。') +
      (s.reel.latched ? (T?.retractKeep ?? '渡筏仍扣在岸邊。') : back ? (T?.retractBack ?? '沒扣住，渡筏退回對岸。') : ''),
  );
  return true;
}

// ---------- simulation ----------

/** Before the player moves: teeth animate, the raft moves (and carries whoever stands on it). */
export function reelStep(g: Game, dt: number): void {
  const s = g.state;
  const R = g.reelDef;
  const F = g.level.ferry;
  if (!R) return;
  const r = s.reel;
  const rate = dt / R.toothSeconds;
  r.anim = r.anim < r.teeth ? Math.min(r.teeth, r.anim + rate) : Math.max(r.teeth, r.anim - rate);
  // A press made while the last tooth was still moving.
  if (!r.hooked || g.frozen) g.reelQueued = 0;
  else if (g.reelQueued && settled(g)) {
    const d = g.reelQueued;
    g.reelQueued = 0;
    reelPull(g, d, true);
  }
  // Level 8 finale: the residents sew while the last red line is pulled out and held.
  if (R.finale && r.hooked && r.teeth >= R.teeth && settled(g) && s.sew < 1) {
    s.sew = Math.min(1, s.sew + dt / R.finale.sewSeconds);
    if (s.sew >= 1) g.say(R.finale.sewn);
  }
  if (!F) return;
  const f = s.ferry;
  const carried = g.region() === 'raft';
  const before = f.raftX;
  if (f.riding) {
    const speed = Math.abs(F.xs[0] - F.xs[F.xs.length - 1]) / F.rideSeconds;
    const d = f.target - f.raftX;
    f.raftX = raftStop(g, f.raftX, f.raftX + Math.sign(d) * Math.min(Math.abs(d), speed * dt));
    if (Math.abs(f.target - f.raftX) < 1e-6) {
      const far = f.riding > 0;
      f.riding = 0;
      const tooth = far ? 0 : R.teeth;
      r.teeth = r.anim = tooth;
      r.latched = !far;
      g.say(far ? `渡筏靠上右岸，護欄放下。${f.basket === 'raft' ? '把布籃交給染坊。' : ''}` : '渡筏回到左岸，止回扣自動扣住。');
    }
  } else {
    f.raftX = raftAt(g, r.anim);
  }
  if (carried) s.player.x += f.raftX - before;
  f.gate += ((gateOpen(g) ? 1 : 0) - f.gate) * Math.min(1, dt * 8);
}

/**
 * After the player moved: the line only stops you walking further away (walking back is always
 * allowed); a fall or jump past its length winds it back automatically (H01 §10).
 */
export function reelLimit(g: Game, oldX: number): void {
  const s = g.state;
  const R = g.reelDef;
  if (!R || !s.reel.hooked) return;
  const p = s.player;
  const len = lineLength(g);
  if (len <= R.maxLength) return;
  if (p.grounded && lineLength(g, { x: oldX, y: p.y + WAIST }) <= len) {
    p.x = oldX;
    p.vx = 0;
    if (!s.notice.startsWith('線拉到底了')) g.say('線拉到底了，往回走一點。');
    return;
  }
  reelRetract(g, '線拉得太遠，自動收回腰側。');
}
