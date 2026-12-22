import { describe, expect, it } from 'vitest';
import { DOORS, DOOR_SETTLE, DoorSense, arrivalDoor, doorBlocked, doorsOf, placeAtDoor } from '../src/game/doors';
import { Game, type Input } from '../src/game/game';
import { applyRepaired, capture, restore } from '../src/game/save';
import { LEVELS } from '../src/level';
import { raftDocked } from '../src/game/reel';

/*
 * H01 §18.24 item 2: walking 02 ↔ 03 ↔ 04 through paired doors (01 ↔ 02 is in doors.test.ts).
 * 04 → 05 is batch 15's own crossing; the 02 workroom and the 04 lane are back layers, not doors.
 */

const DT = 1 / 120;
const SHOP = 'patch-shop';
const LANE = 'laundry-lane';
const PLAZA = 'patchwork-plaza';
const door = (id: string) => DOORS.find((d) => d.id === id)!;

function walk(g: Game, sense: DoorSense, seconds: number, move: number, jump = false) {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const out = sense.step(DT, move);
    if (out) return out;
    g.update(DT, { move, jump } satisfies Input);
  }
  return undefined;
}

/** A level opened as main.ts does: mended when finished, else its checkpoint, then the arrival door. */
function arrive(levelId: string, from: string | null, finished: Set<string>, checkpoint?: ReturnType<typeof capture>) {
  const g = new Game(LEVELS[levelId]);
  if (finished.has(levelId)) {
    g.afterReset = applyRepaired;
    g.reset();
  } else if (checkpoint) restore(g, checkpoint);
  const d = arrivalDoor(levelId, from, finished);
  if (d) placeAtDoor(g, d);
  const fin = new Set([...finished, ...(g.state.won ? [levelId] : [])]);
  return { g, door: d, sense: new DoorSense(g, () => fin) };
}

describe('02 ↔ 03 ↔ 04 door table', () => {
  it('the new doors pair up in both directions (04 → 05: see the 04 ↔ 05 block)', () => {
    expect(door('shop-east').to.door).toBe('lane-west');
    expect(door('lane-west').to.door).toBe('shop-east');
    expect(door('lane-east').to.door).toBe('plaza-west');
    expect(door('plaza-west').to.door).toBe('lane-east');
    expect(doorsOf(PLAZA).map((d) => d.id).sort()).toEqual(['plaza-east', 'plaza-west']);
    expect(doorsOf(SHOP).map((d) => d.id).sort()).toEqual(['shop-east', 'shop-west']);
    expect(doorsOf(LANE).map((d) => d.id).sort()).toEqual(['lane-east', 'lane-west']);
  });

  it('a hand-typed ?from never skips progress', () => {
    // 02 not finished: the road 02 ↔ 03 is not mended.
    expect(arrivalDoor(LANE, 'shop-east', new Set(['old-sheet-valley']))).toBeUndefined();
    expect(arrivalDoor(SHOP, 'lane-west', new Set(['old-sheet-valley']))).toBeUndefined();
    // 03 not finished: 03 ↔ 04 is not mended, even with 04 done some other way.
    expect(arrivalDoor(PLAZA, 'lane-east', new Set([SHOP, PLAZA]))).toBeUndefined();
    expect(arrivalDoor(LANE, 'plaza-west', new Set([SHOP, PLAZA]))).toBeUndefined();
    // Not a neighbour: 02's door never lands in 04, 01's never in 03.
    expect(arrivalDoor(PLAZA, 'shop-east', new Set([SHOP, LANE]))).toBeUndefined();
    expect(arrivalDoor(LANE, 'valley-east', new Set(['old-sheet-valley', SHOP]))).toBeUndefined();
    // Mended: they count.
    expect(arrivalDoor(LANE, 'shop-east', new Set([SHOP]))?.id).toBe('lane-west');
    expect(arrivalDoor(SHOP, 'lane-west', new Set([SHOP]))?.id).toBe('shop-east');
    expect(arrivalDoor(PLAZA, 'lane-east', new Set([LANE]))?.id).toBe('plaza-west');
    expect(arrivalDoor(LANE, 'plaza-west', new Set([LANE]))?.id).toBe('lane-east');
  });

  it('a fresh 03 opened with ?from=shop-east starts at the spawn, not won', () => {
    const { g, door: d } = arrive(LANE, 'shop-east', new Set());
    expect(d).toBeUndefined();
    expect(g.state.won).toBe(false);
    expect(g.state.player.x).toBeCloseTo(LEVELS[LANE].spawn.x);
  });

  it('every arrival point is on safe ground, outside its zone, and never wins on arrival', () => {
    for (const id of ['shop-east', 'lane-west', 'lane-east', 'plaza-west']) {
      const d = door(id);
      expect(d.arrive.x < d.zone.minX || d.arrive.x > d.zone.maxX, id).toBe(true);
      // Unfinished (where that can happen: you arrive at an unfinished 03 from 02, or 04 from 03).
      for (const mended of [true, false]) {
        if (!mended && d.afterWin) continue;
        const g = new Game(LEVELS[d.level]);
        if (mended) {
          g.afterReset = applyRepaired;
          g.reset();
        }
        placeAtDoor(g, d);
        for (let i = 0; i < 240; i++) g.update(DT, { move: 0, jump: false });
        expect(g.state.player.grounded, `${id} mended=${mended}`).toBe(true);
        expect(g.state.player.y).toBeCloseTo(d.arrive.y, 5);
        expect(g.state.player.x).toBeCloseTo(d.arrive.x, 5);
        expect(g.state.won, `${id} mended=${mended}`).toBe(mended);
      }
    }
  });
});

describe('02 ↔ 03 ↔ 04: using the doors', () => {
  it('first clears end on the win card: 02 and 03 east doors wait for the win', () => {
    const shop = new Game(LEVELS[SHOP]);
    expect(doorBlocked(shop, door('shop-east'), new Set())).toBe('這段路還沒修通');
    expect(doorBlocked(shop, door('shop-east'), new Set([SHOP]))).toBe('先走完這一關');
    const lane = new Game(LEVELS[LANE]);
    expect(doorBlocked(lane, door('lane-east'), new Set([SHOP, LANE]))).toBe('先走完這一關');
    lane.state.won = true;
    expect(doorBlocked(lane, door('lane-east'), new Set([SHOP, LANE]))).toBe('完成卡還開著');
    lane.roam();
    expect(doorBlocked(lane, door('lane-east'), new Set([SHOP, LANE]))).toBe('');
  });

  it('no bounce: standing at the arrival point, or walking into the level, never leaves', () => {
    for (const [at, from, fin] of [
      [LANE, 'shop-east', [SHOP]],
      [SHOP, 'lane-west', [SHOP]],
      [PLAZA, 'lane-east', [SHOP, LANE]],
      [LANE, 'plaza-west', [SHOP, LANE]],
    ] as const) {
      const { g, door: d, sense } = arrive(at, from, new Set(fin));
      expect(d, `${at} from ${from}`).toBeDefined();
      expect(walk(g, sense, DOOR_SETTLE + 1.5, 0)).toBeUndefined();
      expect(walk(g, sense, 1, -d!.dir)).toBeUndefined();
    }
  });

  it('04 revisited from 03: the basket stays received, nothing is handed out again', () => {
    const { g } = arrive(PLAZA, 'lane-east', new Set([SHOP, LANE, PLAZA]));
    expect(g.state.delivered).toBe(true);
    expect(g.state.toggles.receive).toBe(true);
    const before = { ...g.state.toggles };
    walk(g, new DoorSense(g, () => new Set([SHOP, LANE, PLAZA])), 2, 1);
    expect(g.state.delivered).toBe(true);
    expect(g.state.won).toBe(true);
    expect(g.state.toggles).toEqual(before);
    expect(g.interactions().some((i) => i.toggle === 'receive' && i.ready)).toBe(false);
  });

  it('errands keep their state through the doors; no resident or find takes F at a new door', () => {
    const fin = new Set(['old-sheet-valley', SHOP, LANE]);
    const patcher = LEVELS[SHOP].residents![0];
    const { g } = arrive(SHOP, 'lane-west', fin);
    g.quests = { [patcher.id]: 'done' };
    g.finishedBefore = true;
    const stage = g.residentStage(patcher);
    walk(g, new DoorSense(g, () => fin), 1, 1);
    expect(g.residentStage(patcher)).toBe(stage);
    expect(g.quests[patcher.id]).toBe('done');
    // Standing in each new door zone: nothing of the level's own is in F's reach there.
    for (const id of ['shop-east', 'lane-west', 'lane-east', 'plaza-west', 'plaza-east', 'ferry-west']) {
      const d = door(id);
      const lv = new Game(LEVELS[d.level]);
      lv.afterReset = applyRepaired;
      lv.reset();
      Object.assign(lv.state.player, { x: (d.zone.minX + d.zone.maxX) / 2, y: d.zone.y, vx: 0, vy: 0, grounded: true, onCloth: false });
      lv.update(DT, { move: 0, jump: false });
      const near = lv.interactions().filter((i) => i.distance < 0.5).map((i) => i.toggle ?? i.id);
      expect(near, id).toEqual([]);
    }
  });

  it('the cart on its way blocks the 04 door back to 03', () => {
    const g = new Game(LEVELS[PLAZA]);
    Object.assign(g.state, { cartStarted: true, delivered: false });
    expect(doorBlocked(g, door('plaza-west'), new Set([LANE]))).toBe('小車還在路上');
  });

  it('leaving an unfinished 03 for 02 and coming back keeps what was done there', () => {
    const fin = new Set([SHOP]);
    const first = arrive(LANE, 'shop-east', fin);
    // Something done in 03 (the guardrail pad laid), then back out through the alley door.
    first.g.state.toggles.pad = true;
    first.g.state.toggleAnim.pad = 1;
    const out = walk(first.g, first.sense, 6, -1);
    expect(out?.id).toBe('lane-west');
    const c = capture(first.g)!;
    expect(c).not.toBeNull();
    // 02 (finished): in through its back door, then straight back.
    const shop = arrive(SHOP, out!.id, fin);
    expect(shop.door?.id).toBe('shop-east');
    expect(shop.g.state.won).toBe(true);
    const back = walk(shop.g, shop.sense, 6, 1);
    expect(back?.id).toBe('shop-east');
    // 03 again: the checkpoint is picked up, still unfinished, at the alley door.
    const again = arrive(LANE, back!.id, fin, c);
    expect(again.door?.id).toBe('lane-west');
    expect(again.g.state.toggles.pad).toBe(true);
    expect(again.g.state.won).toBe(false);
    expect(again.g.state.player.x).toBeCloseTo(door('lane-west').arrive.x);
  });

  it('three round trips 02 ↔ 03 and 03 ↔ 04 (all finished): no replay of a win, never stuck', () => {
    const fin = new Set(['old-sheet-valley', SHOP, LANE, PLAZA]);
    for (const [start, from] of [
      [SHOP, 'lane-west'],
      [PLAZA, 'lane-east'],
    ] as const) {
      let at: string = start;
      let via: string = from;
      const trips: string[] = [];
      for (let i = 0; i < 6; i++) {
        const { g, door: d, sense } = arrive(at, via, fin);
        expect(d?.level, `${at} via ${via}`).toBe(at);
        expect(g.state.won).toBe(true);
        const out = walk(g, sense, 8, d!.dir);
        expect(out, `${at} trip ${i}`).toBeDefined();
        expect(g.state.won).toBe(true);
        trips.push(`${at}→${out!.to.level}`);
        via = out!.id;
        at = out!.to.level;
      }
      expect(new Set(trips).size).toBe(2);
    }
  });
});

describe('02 ↔ 03 ↔ 04: walking the whole way on a revisit (no key but walking)', () => {
  const all = new Set(['old-sheet-valley', SHOP, LANE, PLAZA]);
  it('02 and 03 open with the cloth as the ramp down to the low road', () => {
    for (const id of [SHOP, LANE]) {
      const { g } = arrive(id, null, all);
      expect(g.state.anchor, id).toBe('lower');
    }
  });

  for (const [level, from, to, dir] of [
    [SHOP, 'valley-east', 'shop-east', 1],
    [SHOP, 'lane-west', 'shop-west', -1],
    [LANE, 'shop-east', 'lane-east', 1],
    [LANE, 'plaza-west', 'lane-west', -1],
  ] as const) {
    it(`${level}: in through ${from}, out through ${to}`, () => {
      const { g, sense } = arrive(level, from, all);
      const out = walk(g, sense, 20, dir);
      expect(out?.id, `stopped at x=${g.state.player.x.toFixed(2)} y=${g.state.player.y.toFixed(2)}`).toBe(to);
    });
  }

  it('04: in from 03, the station deck is the way back', () => {
    const { g, sense } = arrive(PLAZA, 'lane-east', all);
    expect(walk(g, sense, 5, -1)?.id).toBe('plaza-west');
  });
});

/* H01 §18.28: 04 ↔ 05 on foot, down the river steps (batch 15's film plays in main.ts). */
const FERRY = 'return-ferry';

describe('04 ↔ 05 door', () => {
  it('pairs both ways; only the 04 side plays the river trip; 04 → 05 waits for 04’s win', () => {
    expect(door('plaza-east').to.door).toBe('ferry-west');
    expect(door('ferry-west').to.door).toBe('plaza-east');
    expect(door('plaza-east').trip).toBe('river');
    expect(door('ferry-west').trip).toBeUndefined();
    expect(door('plaza-east').afterWin).toBe(true);
    const g = new Game(LEVELS[PLAZA]);
    expect(doorBlocked(g, door('plaza-east'), new Set([LANE]))).toBe('這段路還沒修通');
    expect(doorBlocked(g, door('plaza-east'), new Set([LANE, PLAZA]))).toBe('先走完這一關');
  });

  it('no crossing into chapter 2 before 04 is finished, whatever ?from says', () => {
    expect(arrivalDoor(FERRY, 'plaza-east', new Set([SHOP, LANE]))).toBeUndefined();
    expect(arrivalDoor(PLAZA, 'ferry-west', new Set([SHOP, LANE]))).toBeUndefined();
    expect(arrivalDoor(FERRY, 'lane-east', new Set([LANE, PLAZA]))).toBeUndefined();
    expect(arrivalDoor(FERRY, 'plaza-east', new Set([PLAZA]))?.id).toBe('ferry-west');
    expect(arrivalDoor(PLAZA, 'ferry-west', new Set([PLAZA]))?.id).toBe('plaza-east');
  });

  it('05 arrival stands on the bank wherever the raft is, finished or not', () => {
    const F = LEVELS[FERRY].ferry!;
    for (const fin of [[PLAZA], [PLAZA, FERRY]])
      for (const x of F.xs) {
        const { g, door: d } = arrive(FERRY, 'plaza-east', new Set(fin));
        expect(d?.id).toBe('ferry-west');
        Object.assign(g.state.ferry, { raftX: x, target: x });
        for (let i = 0; i < 240; i++) g.update(DT, { move: 0, jump: false });
        expect(g.state.player.grounded).toBe(true);
        expect(g.state.player.y).toBeCloseTo(d!.arrive.y, 5);
        expect(g.state.player.x).toBeCloseTo(d!.arrive.x, 5);
        expect(g.state.won).toBe(fin.includes(FERRY));
      }
  });

  it('04 from 05: dock arrival, the handover is not played back, nothing received twice', () => {
    const fin = new Set([SHOP, LANE, PLAZA]);
    const { g, sense } = arrive(PLAZA, 'ferry-west', fin);
    expect(g.state.won && g.state.delivered).toBe(true);
    const before = { ...g.state.toggles };
    expect(walk(g, sense, DOOR_SETTLE + 1.5, 0)).toBeUndefined();
    expect(walk(g, sense, 1, -1)).toBeUndefined(); // walking into the plaza, away from the door
    expect(g.state.toggles).toEqual(before);
    expect(g.state.cart).toBe(1);
    expect(g.interactions().some((i) => i.toggle === 'receive' && i.ready)).toBe(false);
  });

  it('05 unfinished, reached on foot: the raft can still be recalled with the bell', () => {
    const F = LEVELS[FERRY].ferry!;
    const { g } = arrive(FERRY, 'plaza-east', new Set([PLAZA]));
    Object.assign(g.state.ferry, { basket: 'raft', raftX: F.xs[0], target: F.xs[0] });
    expect(raftDocked(g, 'far')).toBe(true);
    Object.assign(g.state.player, { x: F.bell.x, y: F.bell.y, vx: 0 });
    g.update(DT, { move: 0, jump: false });
    const bell = g.interactions().find((i) => i.id === 'bell');
    expect(bell?.ready).toBe(true);
    g.setFocus(bell);
    expect(g.interact()).toBe(true);
    for (let i = 0; i < Math.round((F.rideSeconds + 0.5) / DT); i++) g.update(DT, { move: 0, jump: false });
    expect(raftDocked(g, 'near')).toBe(true);
  });

  it('three round trips 04 ↔ 05 (both finished), and the whole of 04 on foot', () => {
    const fin = new Set(['old-sheet-valley', SHOP, LANE, PLAZA, FERRY]);
    let at = PLAZA;
    let via = 'ferry-west';
    for (let i = 0; i < 6; i++) {
      const { g, door: d, sense } = arrive(at, via, fin);
      const out = walk(g, sense, 8, d!.dir);
      expect(out, `${at} trip ${i}`).toBeDefined();
      expect(g.state.won).toBe(true);
      via = out!.id;
      at = out!.to.level;
    }
    // 03 → 04 station → bridge → safe deck → dock → hut door, and back the same way.
    const a = arrive(PLAZA, 'lane-east', fin);
    expect(walk(a.g, a.sense, 25, 1)?.id, `stopped at x=${a.g.state.player.x.toFixed(2)}`).toBe('plaza-east');
    const b = arrive(PLAZA, 'ferry-west', fin);
    expect(walk(b.g, b.sense, 25, -1)?.id, `stopped at x=${b.g.state.player.x.toFixed(2)}`).toBe('plaza-west');
  });
});

/* H01 §18.34: 05 ↔ 06 on foot; the river between needs the raft, so the right bank has a bell too. */
const DYE = 'bellows-dyehouse';

describe('05 ↔ 06 door', () => {
  const F = LEVELS[FERRY].ferry!;
  const both = new Set([PLAZA, FERRY, DYE]);
  const idle = (g: Game, seconds: number, move = 0) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) g.update(DT, { move, jump: false });
  };
  const goTo = (g: Game, x: number) => {
    for (let i = 0; i < 2400 && Math.abs(g.state.player.x - x) > 0.05; i++)
      g.update(DT, { move: Math.sign(x - g.state.player.x), jump: false });
    idle(g, 0.3);
    expect(g.state.player.x).toBeCloseTo(x, 0);
  };
  const press = (g: Game, id: string) => {
    const it = g.interactions().find((i) => i.id === id);
    expect(it?.ready, id).toBe(true);
    g.setFocus(it);
    expect(g.interact()).toBe(true);
  };

  it('pairs both ways and waits for 05’s win', () => {
    expect(door('ferry-east').to.door).toBe('dye-west');
    expect(door('dye-west').to.door).toBe('ferry-east');
    const g = new Game(LEVELS[FERRY]);
    expect(doorBlocked(g, door('ferry-east'), new Set([PLAZA]))).toBe('這段路還沒修通');
    expect(doorBlocked(g, door('ferry-east'), new Set([PLAZA, FERRY]))).toBe('先走完這一關');
    expect(doorBlocked(new Game(LEVELS[DYE]), door('dye-west'), new Set([PLAZA]))).toBe('這段路還沒修通');
    expect(arrivalDoor(DYE, 'ferry-east', new Set([PLAZA]))).toBeUndefined();
    expect(arrivalDoor(FERRY, 'dye-west', new Set([PLAZA, DYE]))).toBeUndefined();
    expect(arrivalDoor(DYE, 'plaza-east', both)).toBeUndefined();
    expect(arrivalDoor(DYE, 'ferry-east', new Set([FERRY]))?.id).toBe('dye-west');
  });

  it('06 blocks the way back while the body line is hooked', () => {
    const { g } = arrive(DYE, 'ferry-east', new Set([FERRY]));
    g.state.reel.hooked = true;
    expect(doorBlocked(g, door('dye-west'), new Set([FERRY]))).toContain('身線');
  });

  it('three round trips, 06 finished or not, never bounced back', () => {
    for (const fin of [new Set([PLAZA, FERRY]), both]) {
      let at = DYE;
      let via = 'ferry-east';
      for (let i = 0; i < 6; i++) {
        const { g, door: d, sense } = arrive(at, via, fin);
        expect(d?.level).toBe(at);
        expect(walk(g, sense, 1.5, 0)).toBeUndefined();
        expect(g.state.player.grounded).toBe(true);
        expect(g.state.player.x).toBeCloseTo(d!.arrive.x, 5);
        const out = walk(g, sense, 6, d!.dir);
        expect(out?.id, `${at} trip ${i}`).toBe(d!.id);
        via = out!.id;
        at = out!.to.level;
      }
    }
  });

  it('back from 06: ring on the right bank, ride over, and on to 04', () => {
    const { g, sense } = arrive(FERRY, 'dye-west', both);
    expect(raftDocked(g, 'near')).toBe(true);
    goTo(g, F.bellFar.x);
    press(g, 'bellFar');
    expect(g.interactions().find((i) => i.id === 'bellFar')?.ready).toBe(false); // on its way
    idle(g, F.rideSeconds + 0.3);
    expect(raftDocked(g, 'far')).toBe(true);
    expect(g.state.notice).not.toContain('布籃');
    expect(g.interactions().some((i) => i.id === 'bellFar')).toBe(false);
    goTo(g, F.xs[0]);
    press(g, 'winder');
    expect(g.state.notice).not.toContain('布籃');
    idle(g, F.rideSeconds + 0.5);
    expect(raftDocked(g, 'near')).toBe(true);
    expect(walk(g, sense, 8, -1)?.id).toBe('ferry-west');
    expect(g.state.won && g.state.ferry.basket === 'handed').toBe(true);
  });

  it('from 04 across to 06, and the left bell still calls the raft back once the basket is handed over', () => {
    const { g, sense } = arrive(FERRY, 'plaza-east', both);
    goTo(g, F.xs[F.xs.length - 1]);
    press(g, 'winder');
    idle(g, F.rideSeconds + 0.5);
    expect(raftDocked(g, 'far')).toBe(true);
    expect(walk(g, sense, 8, 1)?.id).toBe('ferry-east');
    Object.assign(g.state.player, { x: F.bell.x, y: F.bell.y, vx: 0 });
    idle(g, 0.1);
    press(g, 'bell');
    idle(g, F.rideSeconds + 0.5);
    expect(raftDocked(g, 'near')).toBe(true);
  });

  it('walking off the right bank with the raft away lands on the cloth, and the ladder leads out', () => {
    const { g } = arrive(FERRY, 'dye-west', both);
    idle(g, 12, -1);
    expect(g.region()).toBe('left');
  });

  it('a first clear is never offered the right bank’s bell', () => {
    const g = new Game(LEVELS[FERRY]);
    Object.assign(g.state.ferry, { basket: 'raft' });
    Object.assign(g.state.player, { x: F.bellFar.x, y: F.bellFar.y });
    idle(g, 0.1);
    expect(raftDocked(g, 'far')).toBe(true);
    expect(g.interactions().some((i) => i.id === 'bellFar')).toBe(false);
  });
});

describe('06 ↔ 07 ↔ 08 (H01 §18.38)', () => {
  const [DYE, POST, BACK] = ['bellows-dyehouse', 'inverted-post', 'quilt-reverse'];
  const all = new Set([DYE, POST, BACK]);

  it('pairs both ways, and waits for the win on the way out', () => {
    for (const [a, b, opens] of [['dye-east', 'post-west', DYE], ['post-east', 'reverse-west', POST]]) {
      expect(door(a).to.door).toBe(b);
      expect(door(b).to.door).toBe(a);
      const g = new Game(LEVELS[door(a).level]);
      expect(doorBlocked(g, door(a), new Set())).toBe('這段路還沒修通');
      expect(doorBlocked(g, door(a), new Set([opens]))).toBe('先走完這一關');
      expect(arrivalDoor(door(b).level, a, new Set())).toBeUndefined();
      expect(arrivalDoor(door(b).level, a, new Set([opens]))?.id).toBe(b);
    }
  });

  it('coming in never bounces you back, whether the level ahead is finished or not', () => {
    for (const [lvl, via, fin] of [
      [POST, 'dye-east', new Set([DYE])], [POST, 'dye-east', all], [DYE, 'post-west', all],
      [BACK, 'post-east', new Set([DYE, POST])], [BACK, 'post-east', all], [POST, 'reverse-west', all],
    ] as const) {
      const { g, door: d, sense } = arrive(lvl, via, new Set(fin));
      expect(walk(g, sense, 1.5, 0), `${lvl} ${via}`).toBeUndefined();
      expect(g.state.player.grounded).toBe(true);
      expect(g.state.player.x).toBeCloseTo(d!.arrive.x, 5);
    }
  });

  it('mended, 06 to 08 and back three times by walking alone', () => {
    for (let i = 0; i < 3; i++) {
      let at = DYE;
      let via = 'ferry-east';
      const path: string[] = [];
      for (const move of [1, 1, -1, -1, -1]) {
        const { g, sense } = arrive(at, via, new Set([...all, 'return-ferry']));
        const out = walk(g, sense, 12, move);
        path.push(out?.id ?? `stuck in ${at}`);
        if (!out) break;
        via = out.id;
        at = out.to.level;
      }
      expect(path).toEqual(['dye-east', 'post-east', 'reverse-west', 'post-west', 'dye-west']);
    }
  });

  it('08 unfinished: the ramp leads back up to the door, with nothing solved', () => {
    const { g, sense } = arrive(BACK, 'post-east', new Set([DYE, POST]));
    g.thread('lower');
    walk(g, sense, 1.5, 1);
    expect(walk(g, sense, 12, -1)?.id).toBe('reverse-west');
  });

  it('07 coming and going leaves the practice bag alone, and its run blocks the doors', () => {
    const { g } = arrive(POST, 'reverse-west', all);
    expect(g.state.sorter.practice).toBeLessThan(0);
    expect(g.state.sorter.basket).toBe('delivered');
    g.state.sorter.practice = 0;
    expect(doorBlocked(g, door('post-west'), all)).toContain('分揀盤');
  });
});
