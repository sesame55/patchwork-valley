import type { Game } from './game';
import { STIFF, targetSag } from './cloth';

/**
 * Stable checkpoints and repaired revisits (H01 §18.2 存檔分層, §17.5 #5).
 *
 * Only mechanism states that hold by themselves are kept: a stitched, settled cloth; latches;
 * flipped covers; open doors; done toggles; finished body-line stages; a delivered basket. Nothing in
 * motion is ever written (a riding raft, a basket on the sorting disc, a cart on its way, a tooth being
 * pulled, a ladder climb, a door still opening): while any of that runs, capture() returns null and the
 * last checkpoint stays. A hooked body line is not kept either (restored unhooked; an unlatched
 * mechanism falls back to tooth 0). The actor always comes back at a safe spawn, never mid-air.
 */
export interface Checkpoint {
  /** Format of this record; bump when fields change meaning. */
  v: 1;
  anchor: 'hang' | 'upper' | 'lower';
  tension: number;
  flipped: boolean;
  latched: boolean;
  unlocked: boolean;
  /** Back door (level 2) fully open. */
  door: boolean;
  sample: boolean;
  /** Done toggle ids (never the winning ones). */
  toggles: string[];
  /** Level 4: the basket stands at the dock, waiting to be received. */
  delivered: boolean;
  /** Body line: a latched mechanism and its tooth (−1…+n), or null. */
  reel: { teeth: number } | null;
  /** Level 5: where the basket is, and whether the raft rests at the far bank. */
  ferry: { basket: 'bank' | 'raft'; far: boolean } | null;
  /** Level 7: postmark taken; basket already sent down to the crooked window. */
  sorter: { postmark: boolean; delivered: boolean } | null;
  /** Level 8: finished stages and the tooth each was left at. */
  stage: number;
  stageTeeth: number[];
  critter: boolean;
}

/** Toggles that end the level: never part of a checkpoint (a won level is revisited instead). */
function winning(g: Game, id: string): boolean {
  const t = g.toggle(id);
  return !!t && (!!t.wins || !!t.handover || g.level.delivery?.receive === id);
}

/** A snapshot of what holds still right now, or null while anything is moving. */
export function capture(g: Game): Checkpoint | null {
  const s = g.state;
  const L = g.level;
  if (s.won || s.climb || s.layerMove || !g.settled) return null;
  if (Math.abs(s.sagVelocity) > 0.05) return null;
  if (Math.abs(s.reel.anim - s.reel.teeth) > 1e-3) return null;
  if (s.ferry.riding) return null;
  if (s.sorter.basket === 'loop' || s.sorter.basket === 'down' || s.sorter.practice >= 0) return null;
  if (s.doorOpening && !s.unlocked) return null;
  if (L.delivery && s.cartStarted && !s.delivered) return null;
  if (L.reelStages && s.sew > 0) return null;
  const F = L.ferry;
  const far = !!F && Math.abs(s.ferry.raftX - F.xs[0]) < 0.01;
  return {
    v: 1,
    anchor: s.anchor,
    tension: s.tension,
    flipped: s.flipped,
    latched: s.latched,
    unlocked: s.unlocked,
    door: s.door >= 1,
    sample: s.sample,
    toggles: Object.keys(s.toggles).filter((id) => s.toggles[id] && !winning(g, id)),
    delivered: !!L.delivery && s.delivered,
    reel: s.reel.latched ? { teeth: s.reel.teeth } : null,
    ferry: F && s.ferry.basket !== 'handed' ? { basket: s.ferry.basket, far } : null,
    sorter: L.sorter ? { postmark: s.sorter.postmark, delivered: s.sorter.basket === 'delivered' } : null,
    stage: s.stage,
    stageTeeth: [...s.stageTeeth],
    critter: s.critter.found,
  };
}

/** Put a stitched cloth straight onto its eyelet, settled (no thread-through animation). */
function stitch(g: Game, anchor: 'hang' | 'upper' | 'lower', tension: number): void {
  const s = g.state;
  s.anchor = anchor;
  s.tension = tension;
  const end = g.anchorPoint(anchor);
  s.origin = { ...end };
  s.end = { ...end };
  s.transition = 1;
  s.sag = targetSag(anchor, tension);
  s.sagVelocity = 0;
}

/**
 * Restore a checkpoint onto a fresh game (after reset). Unknown toggle ids from an older save are
 * skipped; anything that doesn't fit this level is ignored rather than trusted.
 */
export function restore(g: Game, c: Checkpoint): void {
  const s = g.state;
  const L = g.level;
  if (c.v !== 1) return;
  const anchor = c.anchor === 'lower' && L.cover && !c.flipped ? 'hang' : c.anchor;
  if (!L.noBridge) stitch(g, anchor, Math.min(1, Math.max(0, c.tension)));
  s.flipped = !!L.cover && c.flipped;
  s.flap = s.flipped ? 1 : 0;
  s.latched = !!L.rack && c.latched;
  s.rack = s.latched ? 1 : 0;
  if (L.doorBar && c.door) {
    s.doorOpening = true;
    s.door = 1;
  }
  s.unlocked = c.unlocked;
  s.sample = !!L.sample && c.sample;
  for (const id of c.toggles) if (id in s.toggles && !winning(g, id)) s.toggles[id] = true;
  for (const id in s.toggleAnim) s.toggleAnim[id] = s.toggles[id] ? 1 : 0;
  if (L.delivery && c.delivered) {
    Object.assign(s, { cartStarted: true, cart: 1, basket: 1, delivered: true });
  }
  const stages = L.reelStages;
  if (stages) {
    s.stage = Math.max(0, Math.min(stages.length - 1, c.stage | 0));
    s.stageTeeth = c.stageTeeth.slice(0, s.stage);
  }
  const R = g.reelDef;
  if (R && c.reel && !R.finale) {
    const lo = R.padBack ? -R.teeth : 0;
    const t = Math.max(lo, Math.min(R.teeth, c.reel.teeth | 0));
    Object.assign(s.reel, { hooked: false, wrapped: false, latched: t !== 0, teeth: t, anim: t });
  }
  const F = L.ferry;
  if (F && c.ferry) {
    s.ferry.basket = c.ferry.basket;
    // The raft follows the reel when it is not riding: latched at the near bank, or resting far.
    if (!s.reel.latched) {
      s.reel.teeth = s.reel.anim = 0;
      s.ferry.raftX = F.xs[0];
    } else s.ferry.raftX = F.xs[F.xs.length - 1];
    // A basket on a raft resting far is recalled by the bell (H01 §11 05).
    s.ferry.target = s.ferry.raftX;
  }
  if (L.sorter && c.sorter) {
    s.sorter.postmark = c.sorter.postmark;
    if (c.sorter.delivered) {
      s.sorter.basket = 'delivered';
      s.unlocked = true;
    }
  }
  if (L.critter && c.critter) {
    const last = L.critter.spots.length - 1;
    Object.assign(s.critter, { at: last, from: last, t: 1, found: true });
  }
}

/**
 * Revisit a finished level (H01 §18.2 回訪): the world as the player left it mended, looked around
 * freely (won and roaming: no win card, no exit sweep, no ending replay), with the actor at the
 * spawn. Nothing optional is filled in: finds, rubbings, the postmark and the critter stay as the save
 * has them, so they can still be collected. R comes back to this same mended state.
 */
export function applyRepaired(g: Game): void {
  const s = g.state;
  const L = g.level;
  const R = L.reel;
  if (!L.noBridge) stitch(g, L.mendedAnchor ?? 'upper', STIFF);
  if (L.cover) {
    s.flipped = true;
    s.flap = 1;
  }
  if (L.rack) {
    s.latched = true;
    s.rack = 1;
  }
  if (L.doorBar) {
    s.doorOpening = true;
    s.door = 1;
  }
  // Toggles that the main route needs (exit requirements, delivery parts, the dyehouse baffle and the
  // way home's cloth end); never the optional finds.
  const needed = new Set<string>([...(L.exit.requires ?? []), ...(L.delivery?.requires ?? [])]);
  if (R?.post?.needs) needed.add(R.post.needs);
  for (const st of L.reelStages ?? []) if (st.needs) needed.add(st.needs);
  if (L.delivery) needed.add(L.delivery.receive);
  for (const t of L.toggles ?? []) if (needed.has(t.id) && t.needs) needed.add(t.needs);
  for (const t of L.toggles ?? []) if (needed.has(t.id) || t.wins || t.handover || t.mended) s.toggles[t.id] = true;
  for (const id in s.toggleAnim) s.toggleAnim[id] = s.toggles[id] ? 1 : 0;
  if (L.delivery) Object.assign(s, { cartStarted: true, cart: 1, basket: 1, delivered: true });
  s.unlocked = true;
  if (L.ferry && R) {
    // 05 靠岸: the raft waits at the near bank, latched, the basket already handed over.
    Object.assign(s.reel, { hooked: false, wrapped: false, latched: true, teeth: R.teeth, anim: R.teeth });
    s.ferry.raftX = s.ferry.target = L.ferry.xs[L.ferry.xs.length - 1];
    s.ferry.basket = 'handed';
    s.ferry.gate = 1;
  } else if (L.sorter && R) {
    // 07 交件: the disc stays turned to the crooked window, the basket gone through the door.
    Object.assign(s.reel, { hooked: false, wrapped: false, latched: true, teeth: R.teeth, anim: R.teeth });
    s.sorter.basket = 'delivered';
  } else if (L.reelStages) {
    // 08: every stage latched and wound back, the white line holding by itself.
    s.stage = L.reelStages.length;
    s.stageTeeth = L.reelStages.slice(0, -1).map((st) => st.teeth);
  } else if (R) {
    // 06 止回扣固定: bellows held at the last tooth; the ramp down to where the basket went.
    Object.assign(s.reel, { hooked: false, wrapped: false, latched: true, teeth: R.teeth, anim: R.teeth });
    if (!L.noBridge && L.cover) stitch(g, 'lower', STIFF);
  }
  s.won = true;
  s.roaming = true;
  s.player.vx = 0;
  g.say(
    `${L.name}已經修好了，路都還在。四處走走，還沒找到的東西都在原處。`,
  );
}
