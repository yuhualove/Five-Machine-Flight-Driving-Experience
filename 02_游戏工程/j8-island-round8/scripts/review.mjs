import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const out = resolve(process.argv[3] || 'artifacts/review');
const url = pathToFileURL(resolve(process.argv[2] || '../../03_试玩包/歼8海岛战役-第八轮.html')).href;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
try {
  for (const [width, height, touch] of [
    [1440, 900, false],
    [1280, 720, false],
    [844, 390, true],
    [390, 844, true],
    [360, 640, true],
    [667, 375, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1.5,
      hasTouch: touch,
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    page.on('request', (r) => {
      if (r.url().startsWith('http')) errors.push(r.url());
    });
    await page.goto(url + '?verify=1');
    const shot = async (name) => {
      await page.screenshot({
        path: resolve(out, width + '-' + name + '.jpg'),
        quality: 94,
        scale: 'css',
        animations: 'disabled',
      });
    };
    const advance = (s) => page.evaluate((t) => j8Verify.advance(t, false), s);
    const click = (selector) => page.locator(selector)[touch ? 'tap' : 'click']({ timeout: 3500 });
    await page.locator('#start').waitFor({ timeout: 5000 });
    await shot('标题');
    await click('#start');
    await advance(0.8);
    await shot('起飞');
    await advance(4.8);
    await shot('预警');
    await advance(1.4);
    await shot('瞄准');
    await click('#map-toggle');
    assert.equal(await page.locator('#map').isVisible(), false);
    await click('#map-toggle');
    if (touch) await click('[data-key=Space]');
    else await page.keyboard.press('Space');
    await advance(0.1);
    assert.equal(await page.locator('#ammo').innerText(), '11');
    await advance(0.68);
    await shot('投放');
    await click('#pause');
    await shot('暂停');
    await click('#pause-audio');
    await click('#resume');
    if (!touch) {
      for (let i = 0; i < 10; i++) {
        await page.keyboard.press('Escape');
        await click('#restart');
        await advance(0.1);
      }
      await advance(2.85);
      await page.keyboard.down('ArrowUp');
      await advance(2.94);
      await page.keyboard.up('ArrowUp');
      await advance(2.88);
      await shot('高空');
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log('六种窗口的标题、飞行、地图开合、投放、暂停、音效和重开已验证');
} finally {
  await browser.close();
}
