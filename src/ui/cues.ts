import type { Game } from '../game/game';
import type { Guidance } from '../game/guide';
import type { LevelData, Vec2 } from '../level/types';
import type { GameView } from '../render/view';
import { heightAtX } from '../game/cloth';
import { dropPad } from '../game/reel';

/**
 * Visual cues for the current goal (toggle: 提示 button or H, saved in localStorage):
 *  - a bouncing arrow and a pulsing ring at the place to go or the thing to operate;
 *  - a glow on the control button the goal text asks for (按 1／2／E／Q／F／X).
 * Targets are looked up by goal title, so guide.ts stays text-only.
 */

const KEY = 'patchwork-valley.cues';

type Point = (L: LevelData, g: Game) => Vec2 | null | undefined;

const spot = (id: string): Point => (L) => L.toggles?.find((t) => t.id === id)?.spot;
const at = (x: number, y: number): Point => () => ({ x, y });
const exit: Point = (L) => L.exit;
const check: Point = (L) => L.rack?.check;
const coverTop: Point = (L) => {
  const z = L.cover?.triggers.reduce((a, b) => (b.y > a.y ? b : a));
  return z && { x: (z.minX + z.maxX) / 2, y: z.y };
};
const coverLow: Point = (L) => {
  const z = L.cover?.triggers.reduce((a, b) => (b.y < a.y ? b : a));
  return z && { x: (z.minX + z.maxX) / 2, y: z.y };
};

/** Goal title → where to point. Titles not listed get no scene arrow (button glow only). */
const TARGETS: Record<string, Record<string, Point>> = {
  'old-sheet-valley': {
    從下方掀開掛布: coverLow,
    翻開右岸掛布: coverTop,
    走過布橋: coverTop,
    碰觸谷底的青色拉環: (L) => L.touchLatch,
    下到谷底: (L) => L.touchLatch,
    沿布坡走回左岸: at(-3.2, 2.5),
    走進右岸出口: exit,
    '過橋，從出口離開': exit,
  },
  'patch-shop': {
    從下層翻開覆布: coverLow,
    沿布坡走回左岸: at(-3.2, 2.5),
    扣住工具架: check,
    過橋到右岸: check,
    翻開覆布: coverTop,
    從後門離開: exit,
    '下到下層，從後門離開': exit,
    沿坡道下到下層: (L) => L.doorBar,
    拉開門栓: (L) => L.doorBar,
    下到下層: at(1.5, 0.42),
    '拆線，下到下層': at(1.5, 0.42),
  },
  'laundry-lane': {
    走上中央維修架: at(-3.3, 2.3),
    撿起布夾樣板: spot('template'),
    下方調整區: (L, g) => (g.state.toggles.template ? { x: -3.3, y: 2.3 } : spot('template')(L, g)),
    把床單夾到上方: spot('sheet'),
    '回中央架，改接低坡': at(-3.0, 2.3),
    '回中央架，改接低坡出巷': at(-3.0, 2.3),
    放下布橋墊: spot('pad'),
    床單擋住了出口: (L, g) => (g.state.toggles.template ? { x: -3.0, y: 2.3 } : spot('template')(L, g)),
    走出送布口: exit,
    走回中央架: at(-3.0, 2.3),
    過橋到曬布架: at(1.6, 3.4),
    沿坡道下到送布口: (L, g) => (g.state.toggles.pad ? L.exit : spot('pad')(L, g)),
    沿坡道回中央架: at(-3.0, 2.3),
  },
  'patchwork-plaza': {
    領收布籃: spot('receive'),
    扣住送貨架: check,
    送貨架降下去了: at(-3.5, 2.3),
    翻開廣場掛布: coverTop,
    啟動收件台: spot('station'),
    下去補上軌道: at(-3.5, 2.3),
    過橋到安全平臺: check,
    放倒承托板: spot('board'),
    回到上層: at(-3.5, 2.3),
    從溝槽爬出來: at(0.6, 0.42),
    沿台階回左站: at(-3.5, 2.3),
    沿坡道走到右下: spot('board'),
  },
};

const reelPoint = (k: 'handle' | 'check'): Point => (_L, g) => g.reelDef?.[k];
const padCentre: Point = (_L, g) => {
  const R = g.reelDef;
  return R && { x: (R.pad.minX + R.pad.maxX) / 2, y: R.pad.y };
};
const raftCentre: Point = (L, g) => L.ferry && { x: g.state.ferry.raftX, y: L.ferry.top };

TARGETS['return-ferry'] = {
  掛上身線: reelPoint('handle'),
  往左退到白針腳墊上: padCentre,
  扣住止回扣: reelPoint('check'),
  走上渡筏: raftCentre,
  '收回身線，走上渡筏': raftCentre,
  轉動筏上發條: raftCentre,
  把布籃交給染坊: spot('handover'),
  從回梯爬上左岸: (L) => L.ladders?.[0] && { x: L.ladders[0].x + 0.2, y: L.ladders[0].y },
  搖鈴召回渡筏: (L) => L.ferry?.bell,
  搖鈴叫渡筏過來: (L) => L.ferry?.bellFar,
  拉回渡筏: padCentre,
  回到左岸: at(-1.0, 0),
};

const ladder = (i: number): Point => (L) => {
  const l = L.ladders?.[i];
  return l && { x: l.x - l.dir * 0.2, y: l.y };
};
const postSpot: Point = (_L, g) => g.reelDef?.post?.spot;

TARGETS['bellows-dyehouse'] = {
  爬上缸沿台: ladder(0),
  過橋到右高台: spot('baffle'),
  拉下擋板拉桿: spot('baffle'),
  回左邊拉風箱: at(-2.4, 2.5),
  下到低台掛線: reelPoint('handle'),
  掛上身線: reelPoint('handle'),
  線擦到缸沿: postSpot,
  缸沿擋住了身線: spot('baffle'),
  把身線繞上導柱: postSpot,
  站上白針腳墊: padCentre,
  扣住止回扣: reelPoint('check'),
  過橋去翻內襯: coverTop,
  翻開內襯: coverTop,
  回到缸沿台: at(-2.6, 2.5),
  '下到缸底，沿坡道回缸沿台': at(1.2, 0.42),
  沿布坡走回缸沿台: spot('send'),
  沿布坡走上缸沿台: spot('send'),
  從回梯爬上缸沿台: ladder(1),
  把布籃送下坡: spot('send'),
};

TARGETS['inverted-post'] = {
  把布接到上扣眼: (L) => L.eyelets.upper,
  扣住接籃架: check,
  過橋扣住接籃架: check,
  下到下層: at(-1.6, 0.42),
  掛上身線: reelPoint('handle'),
  選一個出口: (L) => L.reel && { x: (L.reel.pad.minX + L.reel.pad.maxX) / 2, y: L.reel.pad.y },
  扣住分揀盤: reelPoint('check'),
  改選下層: reelPoint('check'),
  回到右平台: (L) => L.sorter?.tray,
  放籃分揀: (L) => L.sorter?.tray,
  走出歪窗門: exit,
};

TARGETS['quilt-reverse'] = {
  接成坡道上左岸: (L) => L.eyelets.lower,
  走上布坡: (L) => L.eyelets.lower,
  走上左岸: at(-2.6, 2.5),
  翻開回程布頭: spot('clothEnd'),
  掛上布頭下的梭柄: reelPoint('handle'),
  回到左岸: (L, g) => (g.state.stage >= 1 ? ladder(0)(L, g) : reelPoint('handle')(L, g)),
  // Over the footprints on the cloth while there is one to let go of (H01 §18.69).
  下到谷底: (L, g) => {
    const drop = dropPad(g);
    return drop ? { x: drop.x, y: (heightAtX(g.shape, drop.x) ?? drop.y) } : padCentre(L, g);
  },
  站上左邊白墊: padCentre,
  拉起左半窗: padCentre,
  扣住左半窗: reelPoint('check'),
  搭橋到右岸: (L) => L.eyelets.upper,
  過橋到右岸: reelPoint('handle'),
  掛上右岸梭柄: reelPoint('handle'),
  繞過岸邊導柱: postSpot,
  身線擦到岸邊: postSpot,
  站上右邊白墊: padCentre,
  拉下右半窗: padCentre,
  扣住右半窗: reelPoint('check'),
  回到谷底: reelPoint('handle'),
  掛上止回梭: reelPoint('handle'),
  站上中央白墊: padCentre,
  拉出最後一段紅線: padCentre,
};

const BUTTONS: Record<string, string> = {
  '1': 'btn-upper',
  '2': 'btn-lower',
  E: 'btn-tight',
  Q: 'btn-loose',
  F: 'btn-flip',
  X: 'btn-cut',
};

function loadOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export class Cues {
  on = loadOn();
  private readonly root = document.getElementById('cue')!;
  private readonly toggle = document.getElementById('cue-toggle')!;
  private lit: HTMLElement[] = [];

  constructor(
    private readonly game: Game,
    private readonly view: GameView,
  ) {
    this.toggle.addEventListener('click', () => {
      this.set(!this.on);
      this.toggle.blur();
    });
    this.set(this.on);
  }

  set(on: boolean): void {
    this.on = on;
    this.toggle.setAttribute('aria-pressed', String(on));
    this.toggle.firstChild!.textContent = on ? '提示：開 ' : '提示：關 ';
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {
      // Not saved; this session still follows the button.
    }
    if (!on) {
      this.root.hidden = true;
      this.glow([]);
    }
  }

  /** Per frame, after the HUD computed the goal. */
  update(guide: Guidance): void {
    const g = this.game;
    const s = g.state;
    if (!this.on || s.won) {
      this.root.hidden = true;
      this.glow([]);
      return;
    }
    const key = /按 ?([12EQFX])/.exec(guide.text)?.[1] ?? /按 ?([12EQFX])/.exec(guide.title)?.[1] ?? null;
    const ready = g.focus?.ready ?? false;
    // F only glows when something in reach can actually be operated.
    const lit: HTMLElement[] = [];
    if (key && (key !== 'F' || ready)) lit.push(document.getElementById(BUTTONS[key])!);

    const target = this.targetFor(guide);
    // Threading goals: the eyelet already has a label in the scene, so that label glows instead of an arrow.
    if (!target && (key === '1' || key === '2')) lit.push(document.getElementById(key === '1' ? 'pin-upper' : 'pin-lower')!);
    this.glow(lit);
    const p = s.player;
    const arrived = target && p.grounded && Math.abs(p.x - target.x) < 0.3 && Math.abs(p.y - target.y) < 0.15;
    if (!target || arrived) {
      this.root.hidden = true;
      return;
    }
    const pos = this.view.project(target.x, target.y, 0);
    this.root.hidden = false;
    this.root.style.left = `${pos.x}px`;
    this.root.style.top = `${pos.y}px`;
  }

  /** Where the current goal points in the scene (independent of the on/off switch). */
  targetFor(guide: Guidance): Vec2 | null {
    return TARGETS[this.game.level.id]?.[guide.title]?.(this.game.level, this.game) ?? null;
  }

  private glow(els: HTMLElement[]): void {
    if (els.length === this.lit.length && els.every((e, i) => e === this.lit[i])) return;
    for (const e of this.lit) e.classList.remove('cue-glow');
    for (const e of els) e.classList.add('cue-glow');
    this.lit = els;
  }
}
