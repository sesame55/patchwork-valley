import { STIFF } from './cloth';
import type { LevelData } from '../level/types';
import type { Game } from './game';

export interface Guidance {
  step: number; // 1..5 for the progress strip
  title: string;
  text: string;
  /** Short context hint near the action, e.g. “按 F 翻布”. Empty if none. */
  hint: string;
  /** Steps that can be done in any order: done flags per step (overrides “before step = done”). */
  done?: boolean[];
}

export const STEPS = ['搭橋', '翻開掛布', '拆線下谷', '改接成坡', '開門離開'];
const SHOP_STEPS = ['過橋抬架', '扣住工具架', '翻開覆布', '拆線改接', '開門離開'];
const LANE_STEPS = ['上中央架', '夾起床單', '鋪布橋墊', '走出送布口'];

export function stepsFor(level: LevelData): string[] {
  return level.id === 'patch-shop' ? SHOP_STEPS : level.id === 'laundry-lane' ? LANE_STEPS : STEPS;
}

export function guidance(game: Game): Guidance {
  switch (game.level.id) {
    case 'patch-shop':
      return patchShopGuidance(game);
    case 'laundry-lane':
      return laundryLaneGuidance(game);
    default:
      return oldSheetGuidance(game);
  }
}

/** Context hint for F interactions: what F would do here, or what is still missing. */
function interactionHint(game: Game): string {
  const it = game.interactions()[0];
  if (!it) return '';
  if (it.ready) return `按 F ${it.label}`;
  if (it.id === 'check') return '工具架還沒升到頂';
  if (it.id === 'doorBar') return game.state.latched ? '拉環還鬆著' : '工具架還沒扣住';
  if (it.id === 'toggle') {
    const needs = game.toggle(it.toggle!)?.needs;
    return needs ? `還缺${game.toggle(needs)?.name ?? '東西'}` : '';
  }
  return '';
}

function patchShopGuidance(game: Game): Guidance {
  const s = game.state;
  const p = s.player;
  const region = game.region();
  const S = game.level.sample;
  const overSample = !!S && !s.sample && p.onCloth && game.passable && Math.abs(p.x - S.at.x) < 0.6;
  const hint =
    interactionHint(game) ||
    (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : overSample ? '這塊補丁比橋低一截' : '');
  const lower = region === 'valley' || (region === 'air' && p.y < 1.9);
  const onRamp = region === 'cloth' && s.anchor === 'lower';
  const bridgeReady = s.anchor === 'upper' && s.tension >= STIFF;

  if (s.won)
    return {
      step: 6,
      title: '走出了補丁工坊',
      text: `按 R 重新開始。補丁樣片：${s.sample ? '已找到' : '未找到（放鬆布橋試試看）'}`,
      hint: '',
    };

  if (!s.latched) {
    if (lower || onRamp) {
      if (!s.flipped)
        return {
          step: 3,
          title: '從下層翻開覆布',
          text: '你先下來了。走到低扣眼左側的輔助拉繩下，按 F 翻開覆布。',
          hint,
        };
      if (s.anchor !== 'lower')
        return {
          step: 4,
          title: '接成坡道回左岸',
          text: '按 2 或點低扣眼，沿坡道回左岸。之後再搭橋去右岸扣住工具架。',
          hint,
        };
      return { step: 4, title: '沿布坡走回左岸', text: '走到坡道低端，往左爬回左岸。', hint };
    }
    if (region === 'right') {
      if (!game.rackAtTop)
        return {
          step: 1,
          title: '把工具架拉到頂',
          text: '工具架跟著橋面張力升降。按 E 收線到 60% 以上，滑輪才會把它拉到頂。',
          hint,
        };
      return { step: 2, title: '扣住工具架', text: '工具架升到頂了。走到止回扣旁按 F 扣住。', hint };
    }
    if (s.anchor !== 'upper')
      return {
        step: 1,
        title: '把布接到右岸上扣眼',
        text: '按 1 或點上扣眼。收線時，橋面和工具架會一起抬高。',
        hint,
      };
    if (!bridgeReady)
      return { step: 1, title: '收線，把橋面和工具架一起抬高', text: '按 E 收線到 60% 以上。', hint };
    return { step: 1, title: '過橋到右岸', text: '布橋繃緊，工具架升到頂了。往右走到右岸。', hint };
  }

  if (!s.flipped) {
    if (lower)
      return { step: 3, title: '從下層翻開覆布', text: '到低扣眼左側的輔助拉繩下，按 F 翻開覆布。', hint };
    return { step: 3, title: '翻開覆布', text: '往右走到右平台中段的覆布拉環，按 F 翻開。', hint };
  }

  if (!s.doorOpening) {
    if (lower) {
      if (s.anchor !== 'lower')
        return {
          step: 4,
          title: '把布改接到低扣眼',
          text: '按 2 或點低扣眼。布接牢後，門栓旁的拉環會被拖緊。',
          hint,
        };
      return { step: 5, title: '拉開門栓', text: '工具架扣住了，拉環也拖緊了。到門栓旁按 F。', hint };
    }
    if (onRamp) return { step: 5, title: '沿坡道下到下層', text: '往右走下坡道，再到門栓旁按 F。', hint };
    if (region === 'right')
      return {
        step: 4,
        title: s.anchor === 'hang' ? '下到下層' : '拆線，下到下層',
        text:
          (s.anchor === 'hang' ? '' : '按 X 拆線（工具架已扣住，不會降下），') +
          '從右平台左緣跳下去，再按 2 接成坡道。',
        hint,
      };
    return {
      step: 4,
      title: '把布改接到低扣眼',
      text: '按 2 把布改接到低扣眼，沿坡道走到下層。',
      hint,
    };
  }

  if (!s.unlocked) return { step: 5, title: '後門正在打開', text: '等門完全打開再走過去。', hint };
  if (lower) return { step: 5, title: '從後門離開', text: '往右穿過後門。', hint };
  return { step: 5, title: '下到下層，從後門離開', text: '沿坡道走下去，往右穿過後門。', hint };
}

/**
 * Level 3: two independent jobs (sheet from the high side, pad from the low side) in either order.
 * The strip marks each one done on its own; the “now” step is whichever the player is heading for.
 */
function laundryLaneGuidance(game: Game): Guidance {
  const s = game.state;
  const p = s.player;
  const region = game.region();
  const sheet = !!s.toggles.sheet;
  const pad = !!s.toggles.pad;
  const template = !!s.toggles.template;
  const seat = !!s.toggles.seat;
  const done = [s.visitedRight || s.anchor !== 'hang' || sheet || pad, sheet, pad, s.won];
  const hint = interactionHint(game) || (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : '');
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const onBridge = region === 'cloth' && s.anchor === 'upper';
  const onRamp = region === 'cloth' && s.anchor === 'lower';
  const taut = s.anchor === 'upper' && s.tension >= STIFF;

  if (s.won)
    return {
      step: 5,
      title: '走出了雙層曬布巷',
      text: `按 R 重新開始。布夾修補：${seat ? '已完成' : template ? '撿到樣板，空夾座還沒補' : '未完成'}`,
      hint: '',
      done,
    };

  // Side job reminders, appended where they fit.
  const seatNote = !seat && template ? '右邊還有一個空夾座，可以用樣板補上。' : '';

  if (region === 'pit' || region === 'stairs' || (region === 'air' && p.y < 1.0 && p.x < 1.6)) {
    const pick = template ? '' : '地上掉著一片布夾樣板。';
    return g(
      sheet ? (pad ? 4 : 3) : 2,
      '下方調整區',
      `布面拆掉或沒接穩就會落到這裡。${pick}沿左邊的固定短梯往上走，就能回到中央架。`,
    );
  }

  if (region === 'high') {
    if (!sheet) return g(2, '把床單夾到上方', '往右走到木夾扣旁，按 F 把擋路的長床單夾起來。' + seatNote);
    if (!pad)
      return g(
        3,
        '回中央架，改接低坡',
        '床單收起來，從這裡看得到送布口的路了。沿布橋走回中央架，按 2 改接低扣眼。' + seatNote,
      );
    return g(4, '回中央架，改接低坡出巷', '兩件事都完成了。沿布橋回中央架，按 2 接成坡道，走下送布口。' + seatNote);
  }

  if (region === 'low' || (region === 'air' && p.x >= 1.6 && p.y < 3.0)) {
    if (!pad) return g(3, '放下布橋墊', '走到護欄前按 F，把護欄上的布橋墊放下來。');
    if (!sheet)
      return g(
        2,
        '床單擋住了出口',
        '長床單從曬布架垂到地上，要從上面夾起來。沿坡道走回中央架，按 1 接高處上扣眼。',
      );
    return g(4, '走出送布口', '護欄和床單都讓開了。往右走出巷子。');
  }

  if (onBridge) {
    if (game.slack) return g(sheet ? 3 : 2, '收線，把布橋拉緊', '布太鬆，會滑到中間。按 E 收線到 60% 以上。');
    return g(sheet ? (pad ? 4 : 3) : 2, sheet ? '走回中央架' : '過橋到曬布架', sheet ? '沿布橋往左走回中央架。' : '往右上走到高處曬布架。');
  }
  if (onRamp) {
    if (!pad || sheet) return g(pad ? 4 : 3, '沿坡道下到送布口', '往右走下坡道。');
    return g(2, '沿坡道回中央架', '往左走回中央架，再按 1 接高處。');
  }

  // Alley, rack, or in the air near them.
  if (!done[0]) return g(1, '走上中央維修架', '沿短梯往右走上中央架。布的固定端在架子右緣，高低兩枚扣眼從那裡都接得到。');
  if (!sheet && !pad)
    return g(
      2,
      '選一條路：高或低',
      '按 1 接高處曬布架（收線到 60% 以上才過得去），或按 2 接低處送布口的坡道。兩件事都要做，先後不拘。',
    );
  if (!sheet) {
    if (s.anchor !== 'upper') return g(2, '改接高處上扣眼', '布墊已經鋪好。按 1 把布接到高處曬布架，去夾起床單。');
    if (!taut) return g(2, '收線，把布橋拉緊', '按 E 收線到 60% 以上，布橋才走得過去。');
    return g(2, '過橋到曬布架', '布橋繃緊了。往右上走到曬布架。');
  }
  if (s.anchor !== 'lower')
    return g(pad ? 4 : 3, '改接低扣眼', '按 2 把布改接到送布口的低扣眼，搭成往下的坡道。');
  return g(pad ? 4 : 3, '沿坡道下到送布口', '往右走下坡道。');
}

function oldSheetGuidance(game: Game): Guidance {
  const s = game.state;
  const region = game.region();
  const stuck = s.player.onCloth && game.slack;
  const hint = game.canFlip() ? '按 F 翻開掛布' : stuck ? '布太鬆了，按 E 收線' : '';
  const bridgeReady = s.anchor === 'upper' && s.tension >= STIFF;

  if (s.won) return { step: 6, title: '走通了舊被單谷', text: '按 R 或「再玩一次」重新開始。', hint: '' };

  if (!s.flipped) {
    if (region === 'valley')
      return {
        step: 2,
        title: '從下方掀開掛布',
        text: '你掉進谷底了。走到右側岩壁前的掛布下，按 F 把它掀起來。',
        hint,
      };
    if (s.visitedRight)
      return { step: 2, title: '翻開右岸掛布', text: '站到右岸邊緣、垂下的掛布上方，按 F 翻布。', hint };
    if (s.anchor !== 'upper')
      return {
        step: 1,
        title: '把布接到右岸上扣眼',
        text: '左岸的布只縫住一端。按 1 或點場景中的「上扣眼」，把線穿過去。',
        hint: '',
      };
    if (!bridgeReady)
      return {
        step: 1,
        title: '收緊線，把布拉成橋',
        text: '按 E 收線。張力不到 60% 時布面太凹，走上去會滑到中間、過不去。',
        hint,
      };
    return { step: 1, title: '走過布橋', text: '布橋繃緊了。往右走到對岸。', hint: '' };
  }

  if (!s.unlocked) {
    if (region === 'valley')
      return { step: 3, title: '碰觸谷底的青色拉環', text: '往左走，碰到地上的青色拉環就會打開出口。', hint };
    if (s.anchor !== 'hang')
      return {
        step: 3,
        title: '拆線，下到谷底',
        text: '按 X 拆開右側接線，再從右岸邊緣往左走下谷底。',
        hint: '',
      };
    return { step: 3, title: '下到谷底', text: '從右岸邊緣往左走，跳下谷底，找到青色拉環。', hint: '' };
  }

  if (region === 'valley' || (region === 'cloth' && s.anchor === 'lower') || (region === 'air' && s.player.y < 2)) {
    if (s.anchor !== 'lower')
      return {
        step: 4,
        title: '把布改接到背面扣眼',
        text: '按 2 或點「背面扣眼」，布會從左岸斜接到谷底，成為回去的坡。',
        hint: '',
      };
    return {
      step: 4,
      title: '沿布坡走回左岸',
      text: '先走到右側岩壁旁的坡道低端，踏上斜布後一路往左，回到左岸。',
      hint: '',
    };
  }

  if (region === 'right')
    return { step: 5, title: '走進右岸出口', text: '出口已經拆開。往右走進去。', hint: '' };

  if (s.anchor !== 'upper')
    return { step: 5, title: '重新接上右岸扣眼', text: '按 1 把同一片布接回上扣眼，再搭一次橋。', hint: '' };
  if (!bridgeReady) return { step: 5, title: '收緊布橋', text: '按 E 收線到 60% 以上，布橋才走得過去。', hint };
  return { step: 5, title: '過橋，從出口離開', text: '布橋繃緊了。往右過橋，走進右岸出口。', hint: '' };
}
