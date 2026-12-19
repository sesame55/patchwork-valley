import { STIFF } from './cloth';
import type { Game } from './game';

export interface Guidance {
  step: number; // 1..5 for the progress strip
  title: string;
  text: string;
  /** Short context hint near the action, e.g. “按 F 翻布”. Empty if none. */
  hint: string;
}

export const STEPS = ['搭橋', '翻開掛布', '拆線下谷', '改接成坡', '開門離開'];

export function guidance(game: Game): Guidance {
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
