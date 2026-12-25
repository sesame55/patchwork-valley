import type { LevelData } from './types';

/**
 * Level 6 · 風箱染坊 (H01 §11), greybox. The first level with both the cloth bridge and the body line.
 *
 * Side view, left → right:
 *  - 低台 (Y 1.3): spawn, the bellows and its handle; the guide post stands against the vat rim wall.
 *  - 缸沿台 (Y 2.5, X −4.0…−2.06): the vat's wide rim. Check, rubbing board, foot pad, the cloth root and
 *    the basket. A return ladder climbs it from the low platform (the line stays hooked on that ladder).
 *  - 染缸 (floor Y 0.42): the valley; a return ladder on its left wall.
 *  - 右高台 (Y 2.5): the glued double cloth hangs on its wall (outer layer + inner lining = the cover
 *    hiding the low eyelet); the baffle lever is further right.
 *
 * 1 → bridge over the vat. Cross, pull the baffle lever: the baffle by the vat wall falls and shows the
 * guide post. Back left, hook the handle. A straight line scrapes the vat rim (contact shown, E refused),
 * so wrap it over the post, climb to the pad: E twice (tooth 1 blows the outer cloth open and slides
 * the rubbing board out; tooth 2 opens the inner lining), latch at the check, X. Cross again, flip the
 * lining (only while latched), 2 → ramp into the vat, back up the ramp, F sends the basket down.
 */

const TOP = 2.5;
const LOW = 1.3;
const VAT = 0.42;
const RIM = -4.0;
const LEFT_EDGE = -2.055;
const RIGHT_EDGE = 2.05;

export const bellowsDyehouse: LevelData = {
  id: 'bellows-dyehouse',
  name: '風箱染坊',
  kicker: '第二章 · 第六段 · 風箱染坊（灰盒）',
  usesAssetManifest: false,
  solids: [
    { minX: -6.4, maxX: RIM, top: LOW, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: RIM, maxX: LEFT_EDGE, top: TOP, bottom: -1.2, region: 'left', style: 'bank' },
    { minX: LEFT_EDGE, maxX: RIGHT_EDGE, top: VAT, bottom: -1.2, region: 'valley', style: 'dye' },
    { minX: RIGHT_EDGE, maxX: 6.4, top: TOP, bottom: -1.2, region: 'right', style: 'bank' },
  ],
  bounds: { minX: -5.95, maxX: 5.95 },
  depth: { back: -1.4, front: 0.7 },
  spawn: { x: -4.9, y: LOW },
  // Same bridge as 舊被單谷 (H01 §11: level 8 mirrors it too), rooted on the rim ledge.
  cloth: {
    root: { x: -2.06, y: TOP },
    hangEnd: { x: -1.72, y: 0.78 },
    width: 0.9,
    thickness: 0.05,
  },
  eyelets: {
    upper: { x: 2.06, y: TOP },
    lower: { x: 1.99, y: 0.5 },
  },
  cover: {
    name: '內襯',
    hingeY: TOP,
    minX: 1.42,
    maxX: 2.04,
    bottomY: 0.3,
    z: 0.55,
    // ≈166°: nearly upright once open (was 2.45, which slanted back through the actor, §16 item 16).
    openAngle: 2.9,
    triggers: [
      { minX: RIGHT_EDGE, maxX: 3.2, y: TOP },
      { minX: 1.15, maxX: 1.95, y: VAT },
    ],
    needsReelLatch: '內襯和外布黏在一起，翻不開。先用身線把風箱拉到第二齒並扣住，讓兩層撐開。',
  },
  exit: { x: 5.4, y: TOP, region: 'right', halfWidth: 0.35 },
  lines: {
    opening: '渡口收件員把布籃搬進了染坊，放在坡頂。頭上垂著曬布巷床單的背面。',
    threadLower: '布接到內襯背後的低扣眼，成了一條通往缸底的坡道。回缸沿台把布籃送下來。',
    winTitle: '布籃送進了染坊',
    winLine: '風箱撐開兩層布，布坡把布籃送進缸底，染匠讓它往下走。下一站是倒掛郵局。',
    anchors: ['右高台上扣眼（布橋）', '內襯低扣眼（坡道）', '只縫缸沿（垂下）'],
  },
  ladders: [
    // Low platform → rim ledge. The line stays hooked: this is how you reach the pad after wrapping.
    // reach > the actor's radius (0.16): the wall stops the centre 0.16 short of it.
    { x: RIM, y: LOW, reach: 0.3, dir: 1, top: { x: RIM + 0.25, y: TOP }, keepLine: true },
    // Vat bottom → rim ledge, beside where the hanging cloth falls.
    { x: LEFT_EDGE, y: VAT, reach: 0.4, dir: -1, top: { x: LEFT_EDGE - 0.45, y: TOP } },
  ],
  reel: {
    handle: { x: -5.5, y: LOW, radius: 0.35 },
    handleAt: { x: -5.5, y: LOW + 0.42 },
    pad: { minX: -3.2, maxX: -2.6, y: TOP },
    check: { x: -3.75, y: TOP, radius: 0.2 },
    teeth: 2,
    maxLength: 3.6,
    toothSeconds: 0.3,
    // Spot kept clear of the ladder trigger (−4.3…−4.0) so walking to the post doesn't start a climb.
    post: { spot: { x: -4.65, y: LOW, radius: 0.25 }, at: { x: -4.3, y: TOP + 0.3 }, needs: 'baffle' },
    // The rim ledge's wall and its raised lip: a straight line from the handle up to the pad scrapes it.
    blocks: [{ minX: RIM, maxX: LEFT_EDGE, minY: LOW, maxY: TOP + 0.2, name: '缸沿' }],
    texts: {
      hook: '從腹側挑出紅線頭，掛上風箱拉柄。直接拉會擦到缸沿：先到缸左側的導柱繞線，再爬上腳墊。',
      teeth: [
        '喀，第一齒。風箱鼓起，對岸的外布被吹開，露出一枚回郵章。腳墊旁伸出一塊拓印板。',
        '第二齒，喀。內布也撐開了，兩層之間露出縫隙。到腳墊左邊的止回扣按 F 扣住風箱。',
      ],
      back: ['退回一格，風箱洩氣，外布落回去。', '退回一格，內布貼回外布，外布還鼓著。'],
      notReady: '風箱還沒撐開兩層布',
      full: '兩層布都撐開了。到腳墊左邊的止回扣按 F 扣住風箱。',
      latch: '喀！止回扣咬住木齒，風箱撐著不動。按 X 收回身線，過橋去翻內襯。',
      fallBack: '風箱洩氣，對岸的兩層布落回去黏在一起。',
      retractBack: '沒扣住，風箱洩氣，兩層布又黏回去了。',
      retractKeep: '風箱仍扣著，兩層布撐開。',
      wrap: '把紅線掛進導柱頂的槽裡。線從缸沿上方繞過去了，再爬上腳墊。',
    },
  },
  dye: {
    bellows: { x: -6.0, y: LOW },
    outer: { minX: 1.3, maxX: 2.04, top: TOP - 0.05, bottom: 0.55, z: 0.62 },
    baffle: { x: -4.3, y: LOW },
    stamp: { x: 1.67, y: 1.55 },
  },
  // Only talks (H01 §17.7, §18.40); the scenery draws them. Letters come in stage 2 (§18.39).
  residents: [
    {
      id: 'dye-artisan',
      name: '染匠',
      at: { x: 5.84, y: TOP, z: -0.5 },
      inScene: true,
      reach: 0.8,
      lines: {
        first: '靛藍要泡七次。泡到第七次，布角那扇窗還在，才算染好。',
        thanks: '兩層布黏在一起，風箱鼓起來才分得開。擋板的拉桿就在我旁邊。',
        after: '布籃送下去了。我這雙手啊，藍的，早就洗不掉了。',
      },
    },
  ],
  // 線團鼠 (H01 §15.5, piece 6): hiding behind the bellows (it runs once the player reaches the handle),
  // dashes over to the right high platform, then jumps into the indigo vat when followed across.
  // Trigger 0.8 keeps the spawn (0.95 away) from setting it off.
  critter: {
    id: 'dye-mouse',
    name: '線團鼠',
    label: '摸摸線團鼠',
    spots: [
      { x: -5.85, y: LOW },
      // Inside the lining's flip zone (2.05…3.2): only a flee point, never an F prompt.
      { x: 2.7, y: TOP },
      // Vat floor, clear of the postage (−0.6) and the lining's vat-side trigger (1.15…).
      { x: 0.3, y: VAT },
    ],
    trigger: 0.8,
    z: -0.3,
    flee: [
      '線團鼠縮在風箱後面。你一靠近拉柄，牠就竄上缸沿，一路跳到對岸的高台上。',
      '線團鼠在對岸被你追到，一慌就跳進染缸，整隻泡進靛藍裡。',
    ],
    doneText: '線團鼠在缸底甩了甩，濺出一圈靛藍。牠叼著一段泡得最深的線，你把它捲回牠背上的線團。',
    yarn: { part: 6, line: '泡過靛藍的這一段，顏色最深，也最結實。' },
  },
  toggles: [
    {
      id: 'baffle',
      name: '擋板',
      label: '拉下擋板拉桿',
      spot: { x: 3.6, y: TOP, radius: 0.3 },
      doneText: '拉下拉桿。對岸缸邊的擋板倒下，露出一根頂上有槽的導柱。',
      visual: 'lever',
    },
    {
      id: 'stamp',
      name: '回郵章拓印',
      label: '拓下回郵章',
      spot: { x: -3.42, y: TOP, radius: 0.15 },
      readyAtTooth: 1,
      missing: '拓印板縮在缸沿裡。風箱停在第一齒、外布被吹開時，板子才伸出來。',
      doneText: '拓下半開襯布上的回郵章。「洗了七次，那扇窗還在。」',
      optional: true,
      collect: 'dye-stamp',
      visual: 'rubbing',
    },
    {
      id: 'send',
      name: '送籃',
      label: '把布籃送下坡',
      spot: { x: -2.3, y: TOP, radius: 0.2 },
      needsAnchor: 'lower',
      wins: true,
      receiver: { id: 'dye-artisan', line: '接好了！順著缸底下去，倒掛郵差會在下面接著。' },
      missing: '布還沒接成坡道。翻開右高台的內襯，按 2 接到低扣眼。',
      doneText: '布籃沿坡道滑進染坊下層。',
      visual: 'sendBasket',
    },
    {
      // 探索: the bellows' blast (latched open) blows a tag off the drying racks overhead onto the
      // right high platform, past the baffle lever.
      id: 'laundryTag',
      name: '吹落的曬布標籤',
      label: '撿起吹落的布標',
      spot: { x: 4.6, y: TOP, radius: 0.3 },
      needsState: 'reelLatched',
      waitHint: '這裡什麼也沒有',
      missing: '右高台的角落空空的，頭頂的曬布架偶爾晃一下。',
      doneText: '風箱撐開的那一陣風，把頭頂曬布架上的一張布標吹了下來。上面寫著「雙層曬布巷．三號」，原來頭頂上就是曬布巷。',
      optional: true,
      curio: true,
      collect: 'dye-laundry-tag',
      visual: 'curio',
      // 「三號」 on the tag's face, right of the wooden clip (H01 §15.11 I).
      look: {
        shape: 'card',
        color: '#efe6d2',
        z: -0.5,
        appears: true,
        label: '三號',
        labelOn: { node: 'tag_face', at: [0.018, 0, 0.009], width: 0.1 },
      },
    },
    {
      // 探索: on the vat floor under the bridge/ramp; only lit (and seen) once the lining is flipped open.
      id: 'postage',
      name: '缸底的郵票',
      label: '撈起缸底的郵票',
      spot: { x: -0.6, y: VAT, radius: 0.3 },
      needsState: 'flipped',
      waitHint: '缸底太暗了',
      missing: '缸底黑黑的，看不清楚有什麼。要是有光從對岸照進來就好了。',
      doneText: '翻開內襯後，光從兩層布之間照進缸底。撈起一張泡過染液的郵票，上面的郵戳是倒著蓋的。',
      optional: true,
      curio: true,
      collect: 'dye-postage',
      visual: 'curio',
      // Not there until the lining is flipped (H01 §15.11 I): seen-but-not-takeable read as a bug.
      look: { shape: 'card', color: '#a8752a', z: -0.3, appears: true },
    },
  ],
  decor: [
    // Drying racks of dyed cloth behind the vat, and the dyehouse's lower door at the vat bottom.
    { kind: 'drying-line', x: 0, y: 4.2, w: 4.4, h: 0, z: -1.2 },
    { kind: 'doorframe', x: 1.2, y: VAT, w: 0.8, h: 1.3, z: -1.0 },
    { kind: 'window', x: 4.6, y: 3.3, w: 0.7, h: 0.55, z: -1.15 },
  ],
};
