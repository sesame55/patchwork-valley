import { STIFF } from './cloth';
import type { LevelData } from '../level/types';
import type { Game } from './game';

export interface Guidance {
  step: number; // 1..5 for the progress strip
  title: string;
  text: string;
  /** Short context hint near the action, e.g. “按 F 翻布”. Empty if none. */
  hint: string;
}

export const STEPS = ['搭橋', '翻開掛布', '拆線下谷', '改接成坡', '開門離開'];
const SHOP_STEPS = ['過橋抬架', '扣住工具架', '翻開覆布', '拆線改接', '開門離開'];

export function stepsFor(level: LevelData): string[] {
  return level.id === 'patch-shop' ? SHOP_STEPS : STEPS;
}

export function guidance(game: Game): Guidance {
  return game.level.id === 'patch-shop' ? patchShopGuidance(game) : oldSheetGuidance(game);
}

/** Context hint for F interactions: what F would do here, or what is still missing. */
function interactionHint(game: Game): string {
  const it = game.interactions()[0];
  if (!it) return '';
  if (it.ready) return `按 F ${it.label}`;
  if (it.id === 'check') return '工具架還沒升到頂';
  if (it.id === 'doorBar') return game.state.latched ? '拉環還鬆著' : '工具架還沒扣住';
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
