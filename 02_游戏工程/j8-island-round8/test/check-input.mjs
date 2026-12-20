import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { PILOT_KEYS } from './pilot-input.js';

const source = process.argv[2];
const url = source
  ? new URL(source.startsWith('http') ? source : pathToFileURL(resolve(source)).href)
  : new URL('../../../03_试玩包/歼8海岛战役-第八轮.html',import.meta.url);
url.searchParams.set('verify','1');

const browser = await chromium.launch({ channel:'chrome',headless:true });
try {
  const context = await browser.newContext({ viewport:{ width:1280,height:720 } });
  const page = await context.newPage();
  const read = () => page.evaluate(() => j8Verify.read());
  const advance = seconds => page.evaluate(seconds => j8Verify.advance(seconds,false),seconds);
  await page.goto(url.href);
  await page.locator('#boot').waitFor({ state:'hidden',timeout:15000 });
  await page.locator('#start').click();
  await advance(3.7);

  const ammo = [];
  for (let shot = 0; shot < 6; shot++) {
    await page.keyboard.press(PILOT_KEYS.fire);
    await advance(0.57);
    ammo.push((await read()).player.ammo);
  }
  assert.deepEqual(ammo,[11,10,9,8,7,6]);
  console.log('六次点按后余弹',ammo);

  await page.keyboard.down(PILOT_KEYS.right);
  await advance(0.5);
  assert.ok((await read()).player.bank < -0.3);
  const other = await context.newPage();
  await other.bringToFront();
  if (!await page.locator('#paused').isVisible()) {
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    console.log('无头窗口未触发失焦，已用 blur 事件验证处理逻辑');
  }
  await page.locator('#paused').waitFor({ timeout:2000 });
  const frozen = await read();
  await advance(1);
  assert.deepEqual(await read(),frozen);

  await other.close();
  await page.bringToFront();
  await page.locator('#resume').click();
  await advance(1);
  const resumed = await read();
  const delta = resumed.player.yaw - frozen.player.yaw;
  const headingChange = Math.atan2(Math.sin(delta),Math.cos(delta));
  assert.ok(headingChange > 0 && headingChange < 0.3);
  assert.ok(Math.abs(resumed.player.bank) < 0.01);
  assert.equal(resumed.player.ammo,frozen.player.ammo);
  await page.keyboard.up(PILOT_KEYS.right);
  console.log('暂停冻结状态，恢复后机翼平稳回正，方向键无残留');
} finally {
  await browser.close();
}
