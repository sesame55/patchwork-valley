// In-game art check: renders the actor close up (idle, facing left, mid-stride, pulling)
// plus the full gameplay view, using whatever public/assets/manifest.json points to.
// Output: art/check/*.png (git-ignored). Usage: npm run art-check
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const outDir = new URL('../art/check/', import.meta.url);
await mkdir(outDir, { recursive: true });
const server = await createServer({ server: { port: 5198, strictPort: false }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];

let browser;
for (const channel of ['msedge', 'chrome']) {
  try {
    browser = await chromium.launch({ channel, headless: true, args: ['--enable-unsafe-swiftshader'] });
    break;
  } catch {
    /* next */
  }
}
if (!browser) throw new Error('找不到 Edge 或 Chrome。');
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = async (name) => {
  await page.waitForTimeout(700);
  await page.locator('.view').screenshot({ path: fileURLToPath(new URL(name, outDir)) });
  console.log(`art/check/${name}`);
};

try {
  await page.goto(`${base}?closeup`);
  await page.waitForFunction(() => window.__pv && Number(document.getElementById('view').dataset.frames) > 30);
  console.log(await page.locator('#assets').innerText());
  await shot('actor-idle-right.png');
  await page.keyboard.down('a');
  await page.waitForTimeout(120);
  await page.keyboard.up('a');
  await shot('actor-idle-left.png');
  await page.keyboard.down('d');
  await page.waitForTimeout(450);
  await page.locator('.view').screenshot({ path: fileURLToPath(new URL('actor-walk.png', outDir)) });
  console.log('art/check/actor-walk.png');
  await page.keyboard.up('d');
  await page.keyboard.press('1');
  await page.waitForTimeout(500);
  await page.keyboard.press('e');
  await page.waitForTimeout(150);
  await page.locator('.view').screenshot({ path: fileURLToPath(new URL('actor-pull.png', outDir)) });
  console.log('art/check/actor-pull.png');
  await page.keyboard.press('c');
  await shot('gameplay-view.png');
  if (errors.length) {
    console.error('主控台錯誤：\n' + errors.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
  await server.close();
}
