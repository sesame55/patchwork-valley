import { STIFF } from './cloth';
import type { LevelData } from '../level/types';
import type { Game, Interaction } from './game';
import { letterNote } from './letters';
import { atQuilt, cellHere, festivalGoal } from './festival';
import { riverGoal } from './river';
import { rampInWay, strayGoal, strayNote } from './stray';
import { collectibles } from './progress';
import { dropPad, lineSnag, onPad, raftDocked, settled, snagAdvice } from './reel';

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
const SHOP_STEPS = ['過橋抬架', '扣住工具架', '翻開覆布', '拆線改接', '捲門離開'];
const LANE_STEPS = ['上中央架', '撿布夾樣板', '夾起床單', '鋪布橋墊', '走出送布口'];
const PLAZA_STEPS = ['抬架扣架', '翻開掛布', '補上軌道', '啟動收件台', '領收布籃'];
const FERRY_STEPS = ['掛上身線', '拉筏靠岸', '扣住送籃', '乘筏過河', '交給染坊'];
const DYE_STEPS = ['搭橋過缸', '翻下擋板', '繞柱拉風箱', '翻內襯接坡', '送籃下坡'];
const POST_STEPS = ['抬架扣架', '牽線選出口', '扣住分揀盤', '放籃分揀', '走出歪窗門'];
const QUILT_STEPS = ['翻開布頭', '拉起左半窗', '繞柱拉右半窗', '拉出最後紅線', '收線回家'];

export function stepsFor(level: LevelData): string[] {
  switch (level.id) {
    case 'patch-shop':
      return SHOP_STEPS;
    case 'laundry-lane':
      return LANE_STEPS;
    case 'patchwork-plaza':
      return PLAZA_STEPS;
    case 'return-ferry':
      return FERRY_STEPS;
    case 'bellows-dyehouse':
      return DYE_STEPS;
    case 'inverted-post':
      return POST_STEPS;
    case 'quilt-reverse':
      return QUILT_STEPS;
    default:
      return STEPS;
  }
}

/** What R does once the level is won: a mended level opened again only goes back to its entrance (save.ts). */
const replay = (game: Game) => (game.afterReset ? '按 R 回到入口。' : '按 R 重新開始。');

const HOW_MAX = 3;
/** What is still to be found in this level, by name (this run and the save), with a short 'how' where given. */
function finds(game: Game, how: Record<string, string> = {}, skip = ''): string {
  const left = collectibles(game.level).filter((i) => i.id !== skip && !game.hasFound(i.id));
  if (!left.length) return skip ? '' : '這一關的東西都找齊了。';
  // The how only once few are left: a long list has to stay readable (H01 §18.68).
  return `還沒找到：${left.map((i) => i.name + (how[i.id] && left.length <= HOW_MAX ? `（${how[i.id]}）` : '')).join('、')}。`;
}

export function guidance(game: Game): Guidance {
  const g = levelGuidance(game);
  const stray = strayGoal(game) ?? riverGoal(game) ?? festivalGoal(game);
  // At the quilt the tag by the feet says it; a bubble over the head would cover the very cell (H01 §18.65).
  const covers = atQuilt(game) && !!cellHere(game);
  if (stray) return { ...g, title: stray.title, text: stray.text, hint: covers ? '' : interactionHint(game) };
  // The back layer (H01 §18.13): optional only; the main goal waits in front.
  const BL = game.level.backLayer;
  if (BL && (game.state.layer || game.state.layerMove)) {
    return {
      ...g,
      title: `（可選）${BL.name}`,
      text: BL.guide ?? `這裡只放可選的東西，主線都在前面。看完按 S（或 ↓）回到${BL.front ?? '工坊前面'}${game.state.won ? '' : `，繼續「${g.title}」`}。`,
      hint: interactionHint(game),
    };
  }
  // Looking around after the win: the won text stays, F hints come back.
  if (!game.state.roaming) return g;
  if (game.practiceOffered) {
    // Level 7 without its postmark (H01 §17.5 #1): an optional errand, never a gate.
    return {
      ...g,
      title: '（可選）補蓋繞圈郵戳',
      text: letterNote(game) + '郵差留了一個練習郵包在托盤上。' + rampInWay(game) + '把分揀盤轉向上層（左邊腳墊）並扣住，再到托盤按 F 送出。' + finds(game, {}, 'postmark-loop'),
      hint: interactionHint(game),
    };
  }
  // What is in your bag comes first: the level itself is done.
  return { ...g, text: strayNote(game) + letterNote(game) + g.text, hint: interactionHint(game) };
}

function levelGuidance(game: Game): Guidance {
  switch (game.level.id) {
    case 'patch-shop':
      return patchShopGuidance(game);
    case 'laundry-lane':
      return laundryLaneGuidance(game);
    case 'patchwork-plaza':
      return plazaGuidance(game);
    case 'return-ferry':
      return ferryGuidance(game);
    case 'bellows-dyehouse':
      return dyeGuidance(game);
    case 'inverted-post':
      return postGuidance(game);
    case 'quilt-reverse':
      return quiltGuidance(game);
    default:
      return oldSheetGuidance(game);
  }
}

/** Context hint for F interactions: what F would do here, or what is still missing. */
function interactionHint(game: Game): string {
  const it = game.focus;
  if (!it) return '';
  if (it.ready) return `按 F ${it.label}`;
  return missingHint(game, it);
}

/** Short reason the interaction can't be done yet (the selection tag and the hint line). */
export function missingHint(game: Game, it: Interaction): string {
  if (it.run || it.id === 'ladder') return it.reason;
  if (it.id === 'check') return `${game.rackName}還沒升到頂`;
  if (it.id === 'doorBar') return game.state.latched ? '拉環還鬆著' : '工具架還沒扣住';
  if (it.id === 'reelCheck') return game.reelDef?.texts?.notReady ?? '渡筏還沒靠岸';
  if (it.id === 'post') return game.state.reel.hooked ? '直線會穿過缸沿' : '先掛上身線';
  if (it.id === 'cover') return '兩層布還黏著';
  if (it.id === 'place') {
    const s = game.state;
    if (game.practiceOffered) {
      if (s.sorter.practice >= 0) return '練習郵包還在分揀盤上';
      return s.latched ? '分揀盤要轉向上層並扣住' : '接籃架還沒扣住';
    }
    if (s.sorter.basket !== 'tray') return '布籃還在分揀盤上';
    return s.latched ? '分揀盤還沒扣住' : '接籃架還沒扣住';
  }
  if (it.id === 'winder') return '先按 X 收回身線';
  if (it.id === 'bell' || it.id === 'bellFar') return game.state.reel.hooked ? '先按 X 收回身線' : '';
  if (it.id === 'toggle') {
    const t = game.toggle(it.toggle!);
    if (t?.waitHint) return t.waitHint;
    if (t?.readyAtTooth !== undefined) return '拓印板還縮著';
    if (t?.handover) return '布籃還沒到';
    if (t?.needsAnchor === 'hang') return '布還繃在扣眼上';
    if (t?.needsAnchor) return '布還沒接成坡道';
    if (game.level.delivery?.receive === it.toggle) return game.state.cartStarted ? '布籃還在路上' : '小車還沒出發';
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
      text:
        replay(game) + finds(game, { 'shop-sample': '放鬆布橋試試看' }),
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

  if (!s.unlocked) {
    if (game.doorPull >= 1) return { step: 5, title: '後門正在打開', text: '等門捲到頂再走過去。', hint };
    if (s.anchor !== 'lower')
      return { step: 5, title: '把布接回低扣眼', text: '線一鬆，後門又垂下來了。按 2 或點低扣眼，拉環才拉得動門。', hint };
    return {
      step: 5,
      title: '收緊坡道，把後門捲起來',
      text: '坡道收得多緊，後門就捲得多高。按 E 收線到 100%，門才會捲到頂。',
      hint: hint || (lower && p.x > game.level.exit.gate!.minX - 0.5 ? '門還沒捲到頂，按 E 收線' : ''),
    };
  }
  if (lower) return { step: 5, title: '從後門離開', text: '往右穿過後門。', hint };
  return { step: 5, title: '下到下層，從後門離開', text: '沿坡道走下去，往右穿過後門。', hint };
}

/**
 * Level 3: two independent jobs (sheet from the high side, pad from the low side) in either order.
 * The sheet's clip lacks a jaw, so the template comes up from the pit first (H01 §18.69).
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
  const done = [s.visitedRight || s.anchor !== 'hang' || sheet || pad, template || sheet, sheet, pad, s.won];
  const hint = interactionHint(game) || (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : '');
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const onBridge = region === 'cloth' && s.anchor === 'upper';
  const onRamp = region === 'cloth' && s.anchor === 'lower';
  const taut = s.anchor === 'upper' && s.tension >= STIFF;

  if (s.won)
    return {
      step: 6,
      title: '走出了雙層曬布巷',
      text:
        replay(game) + finds(game, { 'lane-seat': '用撿到的樣板補上' }),
      hint: '',
      done,
    };

  // Side job reminders, appended where they fit.
  const seatNote = !seat && sheet ? '右邊還有一個空夾座，可以用樣板補上。' : '';

  if (region === 'pit' || region === 'stairs' || (region === 'air' && p.y < 1.0 && p.x < 1.6)) {
    return g(
      sheet ? (pad ? 5 : 4) : template ? 3 : 2,
      '下方調整區',
      template
        ? `${sheet ? '' : '樣板收好了，上面的木夾有得補了。'}沿左邊的固定短梯往上走，就能回到中央架。`
        : '地上掉著一片布夾樣板，按 F 撿起來：曬布架的木夾少了它，咬不住床單。左邊的固定短梯通回中央架。',
    );
  }

  if (region === 'roof') {
    // 屋頂 (H01 §18.49): optional, and a way back to the rack that doesn't retrace the bridge.
    const ladder = !!s.toggles.roofLadder;
    return {
      ...g(sheet ? (pad ? 5 : 4) : 3, '（可選）屋頂', ladder
        ? '左邊盡頭的梯子通到中央架，中間的梯子通到曬布架。走到梯子旁按 S（或 ↓）爬下去。'
        : '往右是晾衣繩的盡頭，看得最遠。往左踩著布棚走，盡頭有一把捲起的梯子，可以放到中央架。'),
    };
  }

  if (region === 'high') {
    if (!sheet && !template)
      return g(2, '撿起布夾樣板', '木夾少了一片夾面，掉在架子下的調整區。按 X 拆線，從曬布架左緣往下跳，就落在樣板旁。');
    if (!sheet) return g(3, '把床單夾到上方', '往右走到木夾扣旁，按 F 把擋路的長床單夾起來。' + seatNote);
    if (!pad)
      return g(
        4,
        '回中央架，改接低坡',
        '床單收起來，從這裡看得到送布口的路了。沿布橋走回中央架，按 2 改接低扣眼。架上的梯子通到屋頂，也能繞回去。' + seatNote,
      );
    return g(5, '回中央架，改接低坡出巷', '兩件事都完成了。沿布橋回中央架，按 2 接成坡道，走下送布口。' + seatNote);
  }

  if (region === 'low' || (region === 'air' && p.x >= 1.6 && p.y < 3.0)) {
    if (!pad) return g(4, '放下布橋墊', '走到護欄前按 F，把護欄上的布橋墊放下來。');
    if (!sheet && !template)
      return g(
        2,
        '床單擋住了出口',
        '長床單要從上面夾起來，那裡的木夾卻少了一片。按 X 拆線，往左走下調整區撿布夾樣板。',
      );
    if (!sheet)
      return g(
        3,
        '床單擋住了出口',
        '長床單從曬布架垂到地上，要從上面夾起來。沿坡道走回中央架，按 1 接高處上扣眼。門框後面的後巷也通中央架。',
      );
    return g(5, '走出送布口', '護欄和床單都讓開了。往右走出巷子。');
  }

  if (onBridge) {
    if (!sheet && !template)
      return g(2, '撿起布夾樣板', '曬布架的木夾少了一片夾面，就掉在橋下。按 X 拆線，布離開腳下，就落到下方調整區。');
    if (game.slack) return g(sheet ? 4 : 3, '收線，把布橋拉緊', '布太鬆，會滑到中間。按 E 收線到 60% 以上。');
    return g(sheet ? (pad ? 5 : 4) : 3, sheet ? '走回中央架' : '過橋到曬布架', sheet ? '沿布橋往左走回中央架。' : '往右上走到高處曬布架。');
  }
  if (onRamp) {
    if (!pad || sheet) return g(pad ? 5 : 4, '沿坡道下到送布口', '往右走下坡道。');
    if (!template)
      return g(2, '撿起布夾樣板', '夾床單的木夾少了一片。按 X 拆線，布離開腳下，就落到下方調整區撿樣板。');
    return g(3, '沿坡道回中央架', '往左走回中央架，再按 1 接高處。');
  }

  // Alley, rack, or in the air near them.
  if (!done[0]) return g(1, '走上中央維修架', '沿短梯往右走上中央架。布的固定端在架子右緣，高低兩枚扣眼從那裡都接得到。');
  if (!sheet && !template) {
    if (s.anchor === 'lower' && !pad) return g(4, '沿坡道下到送布口', '往右走下坡道，先去低處鋪布橋墊。');
    return g(
      2,
      '撿起布夾樣板',
      `曬布架的木夾少了一片夾面，掉在下方調整區。${s.anchor === 'hang' ? '沿' : '按 X 拆線，沿'}右邊的短梯走下去撿。` +
        (pad ? '' : '想先走低處也行，把布接到低扣眼。'),
    );
  }
  if (!sheet && !pad)
    return g(
      3,
      '選一條路：高或低',
      '按 1 接高處曬布架（收線到 60% 以上才過得去），或按 2 接低處送布口的坡道。兩件事都要做，先後不拘。',
    );
  if (!sheet) {
    if (s.anchor !== 'upper') return g(3, '改接高處上扣眼', '布墊已經鋪好。按 1 把布接到高處曬布架，去夾起床單。');
    if (!taut) return g(3, '收線，把布橋拉緊', '按 E 收線到 60% 以上，布橋才走得過去。');
    return g(3, '過橋到曬布架', '布橋繃緊了。往右上走到曬布架。');
  }
  if (s.anchor !== 'lower')
    return g(pad ? 5 : 4, '改接低扣眼', '按 2 把布改接到送布口的低扣眼，搭成往下的坡道。');
  return g(pad ? 5 : 4, '沿坡道下到送布口', '往右走下坡道。');
}

/**
 * Level 4: four conditions in any order (rack latched and cover flipped from the safe deck,
 * board laid in the yard, station lit on the dock), then the cart runs once and the basket is received.
 */
function plazaGuidance(game: Game): Guidance {
  const s = game.state;
  const p = s.player;
  const region = game.region();
  const board = !!s.toggles.board;
  const station = !!s.toggles.station;
  const done = [s.latched, s.flipped, board, station, s.won];
  // ✦ The river stone sits partly behind the cloth edge: once the board is down, point at the crack
  // from anywhere in the yard, not only within pick-up reach (H05 §11.4).
  const stone = game.toggle('riverStone');
  const stoneNote =
    stone && board && !s.toggles.riverStone && game.region() === 'yard' && Math.abs(p.x - stone.spot.x) < 1.6
      ? '溝壁的縫在發光'
      : '';
  const hint = interactionHint(game) || (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : stoneNote);
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const top = region === 'safe' || region === 'dock' || (region === 'air' && p.y > 2.95 && p.x > 0.6);
  const yard = region === 'yard' || (region === 'cloth' && s.anchor === 'lower' && p.x > 0.8);
  const onBridge = region === 'cloth' && s.anchor === 'upper';
  const ramp = region === 'cloth' && s.anchor === 'lower';
  const below = region === 'low' || region === 'stairs' || region === 'trench' || (region === 'air' && p.y < 2.0);
  const taut = s.anchor === 'upper' && s.tension >= STIFF;
  const ticketNote = s.toggles.ticket ? '' : '右邊牆上掛著一張舊布票，可以翻看。';

  if (s.won) {
    return {
      step: 6,
      title: '布籃送到了',
      text:
        replay(game) + finds(game),
      hint: '',
      done,
    };
  }

  if (s.delivered) {
    if (top) return g(5, '領收布籃', '布籃升到收件台了。走到布籃旁按 F 領收。');
    return g(5, '回上層領收布籃', '回左站按 1 接上扣眼、收緊過橋，再往右走到收件台的布籃旁。');
  }
  if (s.cartStarted) return g(5, '小車出發了', '送貨架抬起、軌道接上、收件台亮燈。看小車把布籃送到右邊，再升上收件台。');

  /** Next upper-deck job, from the safe deck or the dock. */
  const upperJob = (): Guidance | null => {
    if (!s.latched)
      return game.rackAtTop
        ? g(1, '扣住送貨架', '送貨架升到頂了。走到橋頭的止回扣旁按 F 扣住。')
        : g(1, '送貨架降下去了', '布橋沒有繃緊，送貨架升不到頂。' + (s.anchor === 'upper' ? '' : '按 1 接上扣眼，') + '按 E 收緊到 60% 以上。');
    if (!s.flipped) return g(2, '翻開廣場掛布', '往右走到平臺邊垂下的掛布上方，按 F 翻開。');
    if (!station) return g(4, '啟動收件台', '往右走到收件台的燈旁按 F。');
    return null;
  };

  if (top) {
    const job = upperJob();
    if (job) return job;
    return g(
      3,
      '下去補上軌道',
      '掛布背面的舊路圖少了一塊承托板。' + (s.anchor === 'lower' ? '' : '按 2 改接低扣眼，') + '從平臺左緣走下布坡，往右走到右下。',
    );
  }

  if (onBridge) {
    if (game.slack) return g(1, '收線，把布橋拉緊', '布太鬆，會滑到中間。按 E 收線到 60% 以上。');
    return g(s.latched ? (s.flipped ? 4 : 2) : 1, '過橋到安全平臺', '往右上走到橋頭的安全平臺。');
  }

  if (yard || ramp) {
    if (!board)
      return g(3, '放倒承托板', `走到溝槽邊豎著的承托板旁，按 F 讓它倒下補上軌道。${ticketNote}`);
    return g(
      !s.latched ? 1 : !s.flipped ? 2 : 4,
      '回到上層',
      `軌道接好了。走過承托板，沿台階回左站，按 1 接上扣眼。${ticketNote}`,
    );
  }

  if (below) {
    if (region === 'trench') return g(3, '從溝槽爬出來', '溝槽右邊太高跳不上去。沿左邊的台階爬出來，再沿台階回左站。');
    return g(!s.latched ? 1 : !s.flipped ? 2 : !board ? 3 : 4, '沿台階回左站', '往左沿台階走上左站。');
  }

  // On the left station (or in the air near it): pick the next path.
  const needTop = !s.latched || !s.flipped || (board && !station);
  if (needTop) {
    const step = !s.latched ? 1 : !s.flipped ? 2 : 4;
    if (s.anchor !== 'upper')
      return g(
        step,
        '把布接到上扣眼',
        s.latched ? '按 1 或點上扣眼，搭橋到安全平臺。' : '按 1 或點上扣眼。收線時，左站下方的送貨架會跟著抬起。',
      );
    if (!taut) return g(step, s.latched ? '收線，把布橋拉緊' : '收線，抬起送貨架', '按 E 收線到 60% 以上，布橋才走得過去。');
    return g(step, '過橋到安全平臺', '布橋繃緊了。往右上走到安全平臺。');
  }
  if (!board) {
    if (s.anchor !== 'lower') return g(3, '改接低扣眼', '按 2 或點低扣眼，布會越過溝槽搭到右下。');
    return g(3, '沿坡道走到右下', '往右走下坡道，越過溝槽。');
  }
  return g(4, '把布接到上扣眼', '按 1 搭橋到安全平臺，再往右走到收件台。');
}

/**
 * Level 5: hook the line, back onto the pad, pull the raft over two teeth, latch it (basket boards),
 * wind the line back, ride across, hand the basket over. Falls go down the river and up the ladder.
 */
function ferryGuidance(game: Game): Guidance {
  const s = game.state;
  const R = game.level.reel!;
  const p = s.player;
  const region = game.region();
  const f = s.ferry;
  const r = s.reel;
  const basketMoved = f.basket !== 'bank';
  const done = [
    r.hooked || basketMoved,
    basketMoved || (r.teeth >= R.teeth && settled(game)),
    basketMoved,
    f.basket === 'handed' || (basketMoved && raftDocked(game, 'far')),
    s.won,
  ];
  const hint = interactionHint(game);
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const ripple = game.toggle('ripple') && !s.toggles.ripple;

  if (region === 'roof') {
    // 軌道步道 (H01 §18.50): optional; walks over the river, but only the raft carries the basket.
    const open = !!s.toggles.trackLadder;
    const rest = f.basket === 'handed' ? '' : '布籃還是要靠渡筏載。';
    return {
      step: s.won ? 6 : basketMoved ? 5 : 1,
      title: '（可選）軌道步道',
      text: open
        ? `兩頭的梯子各通一岸，走到梯子旁按 S（或 ↓）爬下去。${rest}`
        : `這是廣場小車的軌道，正好架在河上。踩著吊板往左走，盡頭有一把捲起的梯子，可以放到左岸。${rest}`,
      hint,
      done,
    };
  }
  if (s.won) {
    // Looking around: the river is the one stretch that takes more than walking (H01 §18.34).
    const back = (title: string, text: string): Guidance => ({ step: 6, title, text, hint, done });
    if (region === 'right' && !f.riding && !raftDocked(game, 'far'))
      return back('搖鈴叫渡筏過來', '渡筏在左岸。到右岸邊的鈴旁按 F，它會划過來接你；也可以爬梯子，走上面的軌道過河。往右走進染坊，就到風箱染坊。');
    if (region === 'left' && !f.riding && !raftDocked(game, 'near') && !r.hooked)
      return back('搖鈴召回渡筏', '渡筏在對岸。到岸邊的鈴旁按 F，把它叫回來。' + (s.toggles.trackLadder ? '也可以爬梯子，走上面的軌道過河。' : ''));
    if (region === 'raft' && !f.riding && !r.hooked)
      return back('轉動筏上發條', '站在渡筏中央按 F，渡筏會載你到對岸；也可以直接走上岸。');
    return {
      step: 6,
      title: '布籃交給了染坊',
      text:
        replay(game) + finds(game, { 'ferry-ripple': '渡筏停在河中央時，腳墊旁的板子會伸出來' }),
      hint: '',
      done,
    };
  }
  if (s.climb) return s.climb.straight ? g(basketMoved ? 5 : 1, '爬梯子', '梯子通到上面的軌道步道。') : g(1, '爬上回梯', '沿回梯爬回左岸。');
  if (region === 'water' || (region === 'air' && p.y < 1.5))
    return g(basketMoved ? 4 : 1, '從回梯爬上左岸', '掉進河裡了，下面有接布接著。往左走到回梯，就會爬回左岸。');
  if (f.riding) return g(4, '渡筏過河中', '站穩，護欄會擋著。等渡筏靠岸。');

  if (region === 'right' || (region === 'raft' && raftDocked(game, 'far'))) {
    if (basketMoved && raftDocked(game, 'far'))
      return g(5, '把布籃交給染坊', '走到渡口收件員旁的桌子，按 F 交件。');
    return g(
      basketMoved ? 4 : 1,
      '回到左岸',
      basketMoved ? '渡筏在河上。從右岸走下河，沿回梯回左岸，再把渡筏叫回來。' : '布籃還在左岸。走下河，沿回梯回左岸。',
    );
  }

  if (region === 'raft') {
    if (r.hooked) return g(4, '先收回身線', '身線還掛著，渡筏走不了。按 X 把紅線收回腰側。');
    return g(4, '轉動筏上發條', '站在渡筏中央按 F，渡筏會載你和布籃到對岸。');
  }

  // Left bank.
  if (basketMoved) {
    if (raftDocked(game, 'near')) {
      if (r.hooked) return g(4, '收回身線，走上渡筏', '渡筏扣住了。按 X 收回身線，再穿過短閘走上渡筏。');
      return g(4, '走上渡筏', '短閘開了。往右走上渡筏，在中央按 F 轉動發條。');
    }
    if (r.hooked)
      return g(4, '拉回渡筏', `站上白針腳墊按 E 把渡筏拉回來（${r.teeth}/${R.teeth}），或先按 X 收線，再搖岸邊的鈴。`);
    return g(4, '搖鈴召回渡筏', '渡筏在對岸。到岸邊的鈴旁按 F，把它叫回來。');
  }
  if (!r.hooked)
    return g(1, '掛上身線', '對岸的渡筏載不了人也載不了籃。走到岸邊的木梭拉柄旁按 F，從腰間挑出紅線掛上去。');
  if (r.teeth >= R.teeth && settled(game)) {
    return g(3, '扣住止回扣', '渡筏靠岸了。走到腳墊左邊的止回扣按 F 扣住，短閘才會打開。');
  }
  if (!onPad(game))
    return g(2, '往左退到白針腳墊上', '線會自己放長。退到白色針腳的腳墊上再拉。');
  return g(
    2,
    '按 E 拉線',
    `站穩，按 E 把渡筏拉近一格（${r.teeth}/${R.teeth}）。` +
      (ripple && r.teeth === 1 ? '渡筏停在河中央時，腳墊旁伸出一塊拓印板，可以按 F 拓下波紋。' : ''),
  );
}

/**
 * Level 7: lift and latch the basket rack with the bridge, turn the sorting disc with the body line on
 * the lower floor (left pad = upper outlet, right pad = lower outlet) and latch it, send the basket from
 * the tray. The upper loop brings it back with a postmark; the lower outlet opens the crooked-window door.
 * Either order works: the rack first or the disc first.
 */
function postGuidance(game: Game): Guidance {
  const s = game.state;
  const p = s.player;
  const r = s.reel;
  const so = s.sorter;
  const region = game.region();
  const lowerSet = r.latched && r.teeth > 0;
  const done = [s.latched, r.teeth > 0 || lowerSet, lowerSet, so.basket === 'delivered', s.won];
  const hint = interactionHint(game) || (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : '');
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const signNote = game.toggle('sign') && !s.toggles.sign ? '不確定走哪邊，可以先翻看左岸的路牌。' : '';
  const below = region === 'valley' || (region === 'air' && p.y < 1.9);
  const onTop = region === 'right' || (region === 'cloth' && s.anchor === 'upper');
  // 分信間 (H01 §18.51): once its upper door is unbolted, the stairs join the two floors.
  const hall = !!s.toggles.hallDoor;

  if (s.won)
    return {
      step: 6,
      title: '走出了倒掛郵局',
      text:
        replay(game) + finds(game, { 'postmark-loop': '把布籃送上上層出口試試看' }),
      hint: '',
    };
  if (so.basket === 'delivered')
    return below
      ? g(5, '走出歪窗門', '歪窗小門打開了。往右走出郵局。')
      : g(5, '下到下層', '布籃已經送進歪窗小門。' + (s.anchor === 'upper' ? (onTop ? '按 X 拆下布橋，從右平台左緣跳到下層' : '按 2 接成坡道，走到下層') : onTop ? '從右平台左緣跳到下層' : '走到下層') + '，往右走出郵局。' + (hall ? '也可以從分信間的階梯走下去。' : ''));
  if (so.basket === 'loop') return g(4, '布籃繞上層', '布籃正從上層出口繞過空郵袋回收架，等它回到托盤。');
  if (so.basket === 'down') return g(4, '布籃送往下層', '布籃正從下層出口滑向歪窗小門。');

  // The body line comes first whenever it is hooked: it can only be used on the lower floor.
  if (r.hooked) {
    if (r.latched)
      return g(
        3,
        '收回身線',
        s.latched
          ? hall
            ? '分揀盤扣住了。按 X 收回身線，走進分信間（拉柄左邊的門按 W），沿階梯上到右平台的托盤放籃。'
            : '分揀盤扣住了。按 X 收回身線，爬郵袋堆回左岸，過橋到右平台的托盤放籃。'
          : '分揀盤扣住了。按 X 收回身線，再用布橋把接籃架抬到頂扣住。',
      );
    if (r.teeth > 0) return g(3, '扣住分揀盤', '窗口露出歪窗，盤子轉向下層了。到拉柄右邊的止回扣按 F 扣住。');
    if (r.teeth < 0)
      return g(
        3,
        '分揀盤轉向上層',
        `窗口露出空郵袋：這是上層回收架。要送回家，按 Q 退回中間，到右邊腳墊再拉；想先試試上層，也可以直接扣住。${signNote}`,
      );
    return g(2, '選一個出口', `站上右邊腳墊按 E，盤子轉向下層（歪窗）；左邊腳墊轉向上層（空郵袋回收架）。${signNote}`);
  }

  if (!s.latched) {
    if (s.anchor !== 'upper') return g(1, '把布接到上扣眼', '按 1，布會從左岸跨到右平台。收緊後，滑輪會把接籃架抬起來。');
    if (game.slack || s.tension < STIFF)
      return g(1, '收緊布橋', '按 E 收線到 60% 以上，滑輪會把接籃架拉到頂。');
    return onTop
      ? g(1, '扣住接籃架', '到右平台接籃架左邊的止回扣按 F。扣住後拆線，架子也會留在高處。')
      : g(1, '過橋扣住接籃架', '走過布橋到右平台，在接籃架左邊的止回扣按 F。');
  }

  if (!r.latched) {
    if (below || (region === 'cloth' && s.anchor === 'lower')) return g(2, '掛上身線', `${rampInWay(game)}到分揀盤正下方的拉柄按 F，掛上身線。${signNote}`);
    return g(2, '下到下層', `分揀盤在下層。${s.anchor === 'hang' ? '' : '按 X 拆下布，'}從${onTop ? '右平台左緣' : '左岸邊緣'}跳下去；回來時爬郵袋堆。` + (onTop ? (hall ? '右邊的門通分信間，階梯也通下層。' : '右平台後面有一扇閂著的門，拉開就多一道階梯可走。') : ''));
  }

  if (r.teeth < 0 && so.postmark)
    return g(3, '改選下層', '上層只會繞回托盤。到下層的止回扣按 F 解扣，再掛身線改拉右邊腳墊。');
  if (!onTop) {
    if (hall && below) return g(4, '回到右平台', '走進分信間（拉柄左邊的門按 W），沿階梯上到右平台的托盤。');
    const bridge = s.anchor === 'upper' && !game.slack ? '走過布橋' : '按 1 搭橋、按 E 收緊，再走過去';
    return g(4, '回到右平台', region === 'left' ? `${bridge}，到右平台的托盤。` : `爬郵袋堆回左岸，${bridge}，到右平台的托盤。`);
  }
  return g(4, '放籃分揀', '接籃架和分揀盤都扣住了。到托盤旁按 F 把布籃放上接籃架。');
}

/** With the line in hand the way down is the cloth: it lets go right over the pad (H01 §18.68). */
function ontoPad(game: Game, side: '左' | '右'): string {
  switch (game.state.anchor) {
    case 'upper':
      return `沿布橋走到腳印記號上，按 2 再按 1，布離開腳下，就落到${side}邊的白墊上。`;
    case 'lower':
      return `沿布坡走到腳印記號上，按 1，布離開腳下，就落到${side}邊的白墊上。`;
    default:
      return `從${side}岸邊緣跳下谷底，走到${side}邊的白墊。`;
  }
}

/**
 * Level 8: three body-line stages from the valley. Stage 0: up to the left bank (ramp), turn the cloth
 * end over, hook its handle, pull the left half-window up from the left pad, latch, X. Stage 1: bridge
 * to the right bank, hook, wrap the post at the bank edge, pull the right half-window down from the
 * right pad, latch, X. Stage 2: hook the shuttle mid-valley, pull from the centre pad, hold while the
 * residents sew, X: the ending.
 */
function quiltGuidance(game: Game): Guidance {
  const s = game.state;
  const p = s.player;
  const r = s.reel;
  const R = game.reelDef!;
  const region = game.region();
  const stage = s.stage;
  const done = [!!s.toggles.clothEnd, stage >= 1, stage >= 2, s.won || (stage >= 2 && r.teeth >= R.teeth), s.won];
  const drop = dropPad(game)?.over ? (s.anchor === 'upper' ? '白墊在正下方：按 2 再按 1' : '白墊在正下方：按 1') : '';
  const hint = interactionHint(game) || drop || (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : '');
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const below = region === 'valley' || (region === 'air' && p.y < 1.9 && Math.abs(p.x) < 2.1);
  const pad = onPad(game);
  const rubNote = stage >= 2 && game.toggle('windowRubbing') && !s.toggles.windowRubbing ? '谷底右邊伸出了拓印板，可以拓下合好的窗格。' : '';

  if (s.won)
    return {
      step: 6,
      title: '路接好了',
      text:
        replay(game) + finds(game, { 'home-window': '谷底右邊的拓印板已經伸出來了' }),
      hint: '',
      done,
    };
  if (s.climb) return g(stage >= 2 ? 4 : 3, '爬上左岸', '沿居民放下的回梯爬上左岸。');

  // Stage 2: the last red line.
  if (stage >= 2) {
    if (!r.hooked) {
      if (!below) return g(4, '回到谷底', `最後一段在谷底中央。${s.anchor === 'hang' ? '' : '按 X 拆下布，'}從岸邊跳下去。${rubNote}`);
      return g(4, '掛上止回梭', `走到谷底中央的止回梭按 F，掛上身線。${rubNote}`);
    }
    if (r.teeth < R.teeth)
      return pad
        ? g(4, '拉出最後一段紅線', '站在中央的白墊上，按 E。')
        : g(4, '站上中央白墊', '往右一步站上止回梭旁的白墊，按 E 拉出紅線。');
    if (s.sew < 1) return g(5, '站穩，等居民縫線', `居民正沿著紅線縫白線。別按 X，也別按 Q。${rubNote}`);
    return g(5, '收回紅線', '白線縫好了。按 X 把紅線收回來，路會自己撐住。');
  }

  // Stage 1: right half-window over the post.
  if (stage === 1) {
    if (!r.hooked) {
      if (region === 'right') return g(3, '掛上右岸梭柄', '走到右岸的梭柄按 F，掛上身線。');
      if (p.onCloth && s.anchor === 'upper') return g(3, '過橋到右岸', '沿布橋走到右岸。');
      if (region === 'left') {
        if (s.anchor !== 'upper') return g(3, '搭橋到右岸', '按 1 或點上扣眼，布會從左岸跨到右岸。');
        if (game.slack) return g(3, '收緊布橋', '按 E 收線，把布橋拉緊再走過去。');
        return g(3, '過橋到右岸', '沿布橋走到右岸的梭柄。');
      }
      return g(3, '回到左岸', s.anchor === 'lower' ? '沿布坡走上左岸，或爬左牆的回梯。' : '往左走進左牆的回梯，爬上左岸。');
    }
    if (r.latched) return g(3, '收回身線', '兩片半窗合上了。按 X 收回身線。');
    if (r.teeth >= R.teeth) return g(3, '扣住右半窗', '到白墊右邊的止回扣按 F 扣住。');
    if (!r.wrapped) {
      if (lineSnag(game)) return g(3, '身線擦到岸邊', `直線會擦到右岸邊緣（紅點處）。${snagAdvice(game)}`);
      if (region === 'right') return g(3, '繞過岸邊導柱', '先到右岸邊緣的導柱按 F，把身線繞上柱頂，再下到谷底。');
    }
    if (!below) return g(3, '下到谷底', ontoPad(game, '右'));
    return pad
      ? g(3, '拉下右半窗', '站在右邊白墊上按 E，把右半窗往下拉到和左半窗一樣高。')
      : g(3, '站上右邊白墊', '走到谷底右邊的白墊，按 E 拉右半窗。');
  }

  // Stage 0: left half-window.
  if (!s.toggles.clothEnd) {
    if (region === 'left') return g(1, '翻開回程布頭', '左岸上有一塊翻起一角的布頭。走過去按 F 翻開。');
    if (p.onCloth && s.anchor === 'lower') return g(1, '走上左岸', '沿布坡往左走上左岸。');
    if (s.anchor !== 'lower') return g(1, '接成坡道上左岸', '你在谷底。按 2 或點低扣眼，布會從左岸搭下來成一道坡。');
    return g(1, '走上布坡', '先往右走到坡道的低端，踏上斜布，再一路往左走上左岸。');
  }
  if (!r.hooked) {
    if (region === 'left') return g(2, '掛上布頭下的梭柄', '走到岸邊的梭柄按 F，掛上身線。');
    return g(2, '回到左岸', '梭柄在左岸邊緣。沿布坡走上左岸。');
  }
  if (r.latched) return g(2, '收回身線', '左半窗扣住了。按 X 收回身線，居民會接上第一段白線。');
  if (r.teeth >= R.teeth) return g(2, '扣住左半窗', '到白墊左邊的止回扣按 F 扣住。');
  if (!below) return g(2, '下到谷底', ontoPad(game, '左'));
  return pad
    ? g(2, '拉起左半窗', '站在左邊白墊上按 E，把左半窗拉到中央。')
    : g(2, '站上左邊白墊', '走到谷底左邊的白墊，按 E 拉左半窗。');
}

/**
 * Level 6: bridge over the vat, pull the baffle lever on the right, wrap the body line over the guide
 * post, pull the bellows two teeth from the pad and latch, flip the inner lining, ramp, send the basket.
 */
function dyeGuidance(game: Game): Guidance {
  const s = game.state;
  const R = game.level.reel!;
  const p = s.player;
  const r = s.reel;
  const region = game.region();
  const baffle = !!s.toggles.baffle;
  const ramp = s.anchor === 'lower' && game.settled;
  const done = [baffle || s.anchor !== 'hang', baffle, r.latched || s.flipped, s.flipped && ramp, s.won];
  const hint = interactionHint(game) || (p.onCloth && game.slack ? '布太鬆了，按 E 收線' : '');
  const g = (step: number, title: string, text: string): Guidance => ({ step, title, text, hint, done });
  const stampNote =
    game.toggle('stamp') && !s.toggles.stamp && r.teeth === 1 && settled(game)
      ? '腳墊左邊伸出了拓印板，可以按 F 拓下回郵章。'
      : '';
  const onLedge = region === 'left' && p.y > 2;
  const onLow = region === 'left' && !onLedge;
  const bridge = (step: number): Guidance | null => {
    if (s.anchor !== 'upper') return g(step, '把布接到上扣眼', '按 1 或點上扣眼，布會從缸沿台跨過染缸，搭到右高台。');
    if (game.slack) return g(step, '收線，把布橋拉緊', '布太鬆，會滑到缸中間。按 E 收線到 60% 以上。');
    return null;
  };

  if (s.won)
    return {
      step: 6,
      title: '布籃送進了染坊',
      text:
        replay(game) + finds(game, { 'dye-stamp': '風箱停在第一齒時，腳墊旁的板子會伸出來' }),
      hint: '',
      done,
    };
  if (s.climb) return g(r.wrapped ? 3 : 1, '爬上缸沿台', '沿梯子爬上缸沿台。');

  // Vat bottom (fell in, or came down to use the ramp).
  if (region === 'valley' || (region === 'air' && p.y < 1.2 && Math.abs(p.x) < 2.1)) {
    if (s.flipped && ramp) return g(5, '沿布坡走回缸沿台', '布坡從低扣眼斜上缸沿台。往左走上坡道。');
    return g(baffle ? 3 : 1, '從回梯爬上缸沿台', '掉進染缸了。往左走到缸壁的回梯，就會爬回缸沿台。');
  }

  if (p.onCloth) {
    if (s.anchor === 'lower') return g(5, '沿布坡走上缸沿台', '往左走上布坡，回到缸沿台的布籃旁。');
    if (game.slack) return g(1, '收線，把布橋拉緊', '布太鬆，會滑到缸中間。按 E 收線到 60% 以上。');
    const goingRight = !baffle || (r.latched && !s.flipped);
    return goingRight
      ? g(r.latched ? 4 : 1, '過橋到右高台', '沿布橋往右走到右高台。')
      : g(3, '回到缸沿台', '沿布橋往左走回缸沿台。');
  }

  if (region === 'right') {
    if (!baffle) return g(2, '拉下擋板拉桿', '往右走到拉桿旁按 F。對岸缸邊的擋板會倒下。');
    if (!r.latched && !s.flipped)
      return g(3, '回左邊拉風箱', '擋板倒了，缸左側露出一根導柱。過橋回缸沿台，從左緣下到低台的風箱拉柄。');
    if (!s.flipped) return g(4, '翻開內襯', '走到右高台邊緣、垂下的雙層布上方，按 F 翻開內襯。');
    if (s.anchor !== 'lower') return g(4, '改接低扣眼', '內襯背後有低扣眼。按 2 或點低扣眼，布會搭成往缸底的坡道。');
    return g(5, '下到缸底，沿坡道回缸沿台', '從右高台邊緣跳進缸底，再沿布坡往左走上缸沿台。');
  }

  // Left side: low platform or rim ledge.
  if (s.flipped) {
    if (s.anchor !== 'lower') return g(4, '改接低扣眼', '按 2 或點低扣眼，布會搭成往缸底的坡道。');
    if (!ramp) return g(4, '布正在接成坡道', '等布搭穩。');
    if (!onLedge) return g(5, '爬上缸沿台', '往右走進缸沿牆邊的梯子，爬上缸沿台。');
    return g(5, '把布籃送下坡', '走到坡頂的布籃旁，按 F 把它送下去。');
  }
  if (!baffle) {
    // Hooked and up on the rim before the baffle is down: the line scrapes, and the post is hidden.
    if (r.hooked && onLedge && lineSnag(game))
      return g(2, '缸沿擋住了身線', `直線會擦到缸沿（紅點處），拉不動。${snagAdvice(game)}`);
    // Hooked anywhere else: E pulls the line (not the bridge) and the line won't reach the far side.
    if (r.hooked)
      return g(2, '先收回身線', `擋板還沒拉下，導柱看不到，身線現在用不上。${snagAdvice(game)}`);
    const b = bridge(1);
    if (b) return b;
    if (onLow) return g(1, '爬上缸沿台', '往右走到缸沿牆邊的梯子，會自動爬上去。');
    return g(1, '過橋到右高台', '布橋繃緊了。往右走過染缸到右高台。');
  }
  if (!r.latched) {
    if (!r.hooked)
      return onLedge
        ? g(3, '下到低台掛線', '從缸沿台左緣走下低台，到風箱拉柄旁按 F 掛上身線。')
        : g(3, '掛上身線', '走到風箱拉柄旁按 F，從腰間挑出紅線掛上去。');
    if (!r.wrapped) {
      if (onLedge && lineSnag(game))
        return g(3, '線擦到缸沿', `直線會擦到缸沿（紅點處），拉不動。${snagAdvice(game)}回低台就看得到導柱。`);
      return g(3, '把身線繞上導柱', '往右走到缸沿牆邊的導柱旁，按 F 把紅線掛進柱頂的槽。');
    }
    if (onLow) return g(3, '爬上缸沿台', '往右走進梯子爬上缸沿台，身線會跟著。');
    if (r.teeth >= R.teeth && settled(game)) return g(3, '扣住止回扣', '兩層布都撐開了。走到腳墊左邊的止回扣按 F 扣住風箱。');
    if (!onPad(game)) return g(3, '站上白針腳墊', `走到缸沿台中間的白針腳墊上再拉。${stampNote}`);
    return g(3, '按 E 拉風箱', `站穩，按 E 拉風箱一齒（${r.teeth}/${R.teeth}）。${stampNote}`);
  }
  if (r.hooked) return g(4, '收回身線', `風箱扣住了。按 X 收回身線，再過橋去翻內襯。${stampNote}`);
  const b = bridge(4);
  if (b) return b;
  if (onLow) return g(4, '爬上缸沿台', '往右走到梯子爬上缸沿台，再過橋。');
  return g(4, '過橋去翻內襯', '沿布橋走到右高台，在邊緣按 F 翻開內襯。');
}

function oldSheetGuidance(game: Game): Guidance {
  const s = game.state;
  const region = game.region();
  const stuck = s.player.onCloth && game.slack;
  const hint = game.canFlip() ? '按 F 翻開掛布' : stuck ? '布太鬆了，按 E 收線' : interactionHint(game);
  const bridgeReady = s.anchor === 'upper' && s.tension >= STIFF;

  if (s.won)
    return {
      step: 6,
      title: '走通了舊被單谷',
      text:
        replay(game) + finds(game),
      hint: '',
    };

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
