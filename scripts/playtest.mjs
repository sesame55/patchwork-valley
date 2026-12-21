// Automated desktop playtest: drives the real page with keyboard/mouse input in Edge or Chrome,
// walks the full route and saves screenshots to docs/screenshots/.
// Usage: npm run playtest            (starts its own Vite dev server)
//        npm run playtest -- --headed
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const headed = process.argv.includes('--headed');
const outDir = new URL('../docs/screenshots/', import.meta.url);
await mkdir(outDir, { recursive: true });

const server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];

let browser;
// Edge or Chrome on a desktop; the bundled Chromium (cloud containers, CI) as the last resort.
for (const channel of ['msedge', 'chrome', undefined]) {
  try {
    browser = await chromium.launch({ channel, headless: !headed, args: ['--enable-unsafe-swiftshader'] });
    console.log(`browser: ${channel ?? 'chromium'}`);
    break;
  } catch {
    /* try next */
  }
}
if (!browser) throw new Error('找不到 Edge、Chrome 或 Chromium。');

const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const log = [];
const check = (ok, name) => {
  log.push(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  console.log(log.at(-1));
  if (!ok) throw new Error(name);
};
const state = () =>
  page.evaluate(() => {
    const { game } = window.__pv;
    const s = game.state;
    return {
      anchor: s.anchor, tension: s.tension, flipped: s.flipped, unlocked: s.unlocked, won: s.won,
      x: s.player.x, y: s.player.y, region: game.region(), walkable: game.walkable,
      slack: game.slack, passable: game.passable, onCloth: s.player.onCloth, grounded: s.player.grounded,
    };
  });
const until = (fn, timeout = 15000) => page.waitForFunction(fn, null, { timeout, polling: 30 });
const hold = async (key, predicate, timeout = 15000) => {
  await page.keyboard.down(key);
  try {
    await until(predicate, timeout);
  } finally {
    await page.keyboard.up(key);
  }
  await page.waitForTimeout(250);
};
// Do eyelet labels or the hint bubble cover the actor or each other on screen?
const labelClashes = () =>
  page.evaluate(() => {
    const { game, view } = window.__pv;
    const p = game.state.player;
    const canvas = document.getElementById('view').getBoundingClientRect();
    const lo = view.project(p.x - 0.26, p.y - 0.02, 0);
    const hi = view.project(p.x + 0.26, p.y + 0.95, 0);
    const actor = { l: lo.x + canvas.left, r: hi.x + canvas.left, t: hi.y + canvas.top, b: lo.y + canvas.top };
    const boxes = ['pin-upper', 'pin-lower', 'hint']
      .map((id) => document.getElementById(id))
      .filter((el) => !el.hidden && !el.classList.contains('faded'))
      .map((el) => ({ id: el.id, r: el.getBoundingClientRect() }));
    const hit = (a, b) => a.left < b.r && a.right > b.l && a.top < b.b && a.bottom > b.t;
    const out = [];
    for (const { id, r } of boxes) if (id !== 'hint' && hit(r, actor)) out.push(`${id}×角色`);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j].r;
        if (hit(boxes[i].r, { l: b.left, r: b.right, t: b.top, b: b.bottom })) out.push(`${boxes[i].id}×${boxes[j].id}`);
      }
    return out;
  });
const shot = (name) => page.locator('.view').screenshot({ path: fileURLToPath(new URL(name, outDir)) });
const text = (sel) => page.locator(sel).innerText();

try {
  await page.goto(url);
  await until(() => window.__pv && Number(document.getElementById('view').dataset.frames) > 20);
  check((await page.locator('#error').isHidden()), 'WebGL 啟動');
  await shot('01-start.png');
  console.log('goal:', await text('#goal'));

  // 1. Bridge: click the eyelet pin (mouse), then tighten with E.
  await page.locator('#pin-upper').click();
  await page.waitForTimeout(500);
  check((await state()).anchor === 'upper', '點選上扣眼穿線');
  await page.waitForTimeout(600);
  let s = await state();
  check(s.slack && !s.passable, '張力不足時布橋太鬆、標示為過不去');
  await shot('02-loose.png');
  await page.keyboard.press('e');
  await page.keyboard.press('e');
  await page.waitForTimeout(900);
  s = await state();
  check(s.walkable && s.tension >= 0.6, `收線到 ${Math.round(s.tension * 100)}%，布橋可走`);
  console.log('badge:', await text('#b-cloth'));
  await shot('03-taut-bridge.png');

  // Slack bridge under the actor: no falling through, slide into the dip, tighten to get out.
  await hold('d', () => window.__pv.game.state.player.x > 0.4);
  await page.keyboard.press('q');
  await page.waitForTimeout(700);
  s = await state();
  check(s.onCloth && s.grounded, '站在橋上放線：角色留在布面上，沒有穿過去');
  await page.keyboard.down('d');
  await page.waitForTimeout(2000);
  await page.keyboard.up('d');
  await page.waitForTimeout(300);
  s = await state();
  check(s.onCloth && s.x < 1.6, `鬆布上往右走不出去，卡在凹處（x = ${s.x.toFixed(2)}）`);
  check((await text('#b-cloth')) === '太鬆，過不去', '徽章顯示「太鬆，過不去」');
  check(await page.locator('#hint').isVisible(), `情境提示：${await text('#hint')}`);
  await shot('03b-slack-stuck.png');
  await page.keyboard.press('e');
  await page.waitForTimeout(900);
  check((await state()).passable, '收線後布橋拉平，可以繼續走');
  await hold('d', () => window.__pv.game.region() === 'right' && window.__pv.game.state.player.x > 2.4);
  check((await state()).region === 'right', '走過布橋到右岸');
  let clash = await labelClashes();
  check(clash.length === 0, `角色站在上扣眼旁，標籤不遮角色${clash.length ? '：' + clash.join('、') : ''}`);

  // 2. Flip the flap.
  check(await page.locator('#hint').isVisible(), `情境提示：${await text('#hint')}`);
  await page.keyboard.press('f');
  await page.waitForTimeout(900);
  check((await state()).flipped && (await page.locator('#pin-lower').isVisible()), '翻開掛布，露出背面扣眼');
  await page.locator('#oblique').click();
  await page.waitForTimeout(900);
  await shot('04-flap-open-oblique.png');
  await page.locator('#oblique').click();

  // 3. Cut and drop to the valley, touch the latch.
  await page.keyboard.press('x');
  await page.waitForTimeout(700);
  check((await state()).anchor === 'hang', '拆線');
  await hold('a', () => window.__pv.game.region() === 'valley');
  await hold('ArrowLeft', () => window.__pv.game.state.unlocked);
  check((await state()).unlocked, '谷底拉環打開出口');
  console.log('exit badge:', await text('#b-exit'));

  // 4. Ramp.
  await page.keyboard.press('2');
  await page.waitForTimeout(900);
  check((await state()).walkable && (await state()).anchor === 'lower', '改接背面扣眼成坡道');
  await hold('d', () => window.__pv.game.state.player.x > 1.6);
  clash = await labelClashes();
  check(clash.length === 0, `角色站在背面扣眼旁，標籤不遮角色${clash.length ? '：' + clash.join('、') : ''}`);
  await shot('05-ramp.png');
  await hold('a', () => window.__pv.game.region() === 'left');
  check((await state()).region === 'left', '沿坡道回到左岸');

  // Repeated switching keeps the surface in sync (no invisible bridge).
  for (const k of ['2', '1', '2', 'x', '1']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(900);
  const sync = await page.evaluate(() => {
    const { game } = window.__pv;
    const sh = game.shape;
    let worst = 0;
    for (let i = 0; i <= 20; i++) {
      const u = i / 20;
      const x = sh.root.x + (sh.end.x - sh.root.x) * u;
      const y = sh.root.y + (sh.end.y - sh.root.y) * u - 4 * sh.sag * u * (1 - u);
      const h = game.clothHeight(x);
      if (h !== null) worst = Math.max(worst, Math.abs(h - y));
    }
    return worst;
  });
  check(sync < 1e-9, `反覆切換扣眼後碰撞與網格一致（誤差 ${sync}）`);

  // 5. Bridge again, exit.
  s = await state();
  check(s.anchor === 'upper' && s.walkable, '重新接上扣眼搭橋');
  await hold('ArrowRight', () => window.__pv.game.state.player.x > 3.6);
  await shot('06-exit-open.png');
  await hold('d', () => window.__pv.game.state.won);
  // H01 §15.7: the exit walk-out and veil (≈1.9 s) come before the win card.
  await page.waitForTimeout(2300);
  check(await page.locator('#win').isVisible(), '抵達出口，顯示完成畫面');
  await shot('07-win.png');

  // Retry.
  await page.locator('#win button[data-action=reset]').click();
  await page.waitForTimeout(300);
  s = await state();
  check(!s.won && s.anchor === 'hang' && s.x < -4, '完成畫面的「再玩一次」重置關卡');

  check(errors.length === 0, `主控台無錯誤${errors.length ? '：' + errors.join(' / ') : ''}`);
} catch (e) {
  console.error('playtest failed:', e.message);
  await shot('error.png').catch(() => {});
  process.exitCode = 1;
} finally {
  const gl = await page
    .evaluate(() => {
      const c = document.createElement('canvas').getContext('webgl2');
      const d = c?.getExtension('WEBGL_debug_renderer_info');
      return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'unknown';
    })
    .catch(() => 'unknown');
  await writeFile(
    new URL('playtest-result.txt', outDir),
    `${new Date().toISOString()}\nrenderer: ${gl}\n${log.join('\n')}\n${errors.length ? 'errors:\n' + errors.join('\n') : ''}\n`,
  );
  await browser.close();
  await server.close();
}
