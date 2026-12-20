import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BLAST_RADIUS, bombTarget, distance } from '../src/sim.js';
import { createPilot, FIRST_DROP_AT, PILOT_KEYS, PILOT_TICK } from './pilot-input.js';

const project = fileURLToPath(new URL('../',import.meta.url));
const out = resolve(project,'artifacts');
const html = process.argv[2] ? resolve(process.argv[2]) : resolve(project,'../../03_试玩包/歼8海岛战役-第八轮.html');
const url = pathToFileURL(html).href;
const browser = await chromium.launch({ channel: 'chrome',headless: true });
const profile = { viewport: { width:1440,height:900 }, deviceScaleFactor: 1 };
const page = await browser.newPage(profile);
const failures = [];
const outgoing = [];
page.on('pageerror',error => failures.push(error.message));
page.on('console',message => {
  if (message.type() === 'error') failures.push(message.text());
});
page.on('request',request => {
  if (request.url().startsWith('http')) outgoing.push(request.url());
});
const read = () => page.evaluate(() => j8Verify.read());
const advance = (seconds,render = false) =>
  page.evaluate(({ seconds,render }) => j8Verify.advance(seconds,render),{ seconds,render });
const capture = async (path) => {
  const directory = process.env.J8_CAPTURE_DIR || out;
  await mkdir(directory,{ recursive:true });
  await page.screenshot({ path:resolve(directory,path),animations:'disabled' });
};

async function hold(key,seconds,render) {
  await page.keyboard.down(key);
  await advance(seconds,render);
  await page.keyboard.up(key);
}

async function applyKeys(input,pressed) {
  for (const [name,key] of Object.entries(PILOT_KEYS)) {
    if (input[name] && !pressed.has(key)) {
      await page.keyboard.down(key);
      pressed.add(key);
    } else if (!input[name] && pressed.has(key)) {
      await page.keyboard.up(key);
      pressed.delete(key);
    }
  }
}

async function completeCampaign({ sacrifice = false } = {}) {
  const plan = createPilot({ sacrifice });
  const pressed = new Set();
  let game = await read();
  for (let tick = 0; tick < 90 / PILOT_TICK && !game.result; tick++) {
    await applyKeys(plan(game),pressed);
    game = await page.evaluate(seconds => {
      j8Verify.advance(seconds,false);
      return j8Verify.read();
    }, PILOT_TICK);
  }
  for (const key of pressed) await page.keyboard.up(key);
  assert.ok(game.result?.victory,JSON.stringify(game.result));
  const expectedSurvival = !sacrifice;
  assert.equal(game.result.alive,expectedSurvival);
  assert.equal(game.result.sorties,2);
  assert.match(await page.locator('#result-copy').innerText(),expectedSurvival ? /保持飞行/ : /已坠毁/);
  console.log(`Chrome / ${expectedSurvival ? 'survival' : 'after a crash'}: ${game.result.time.toFixed(1)} s, ${game.result.sorties} sorties, ${game.result.removed} cleared`);
}

try {
  await page.goto(url + '?verify=1');
  await page.locator('#boot').waitFor({ state:'hidden',timeout:15000 });
  await page.locator('#start').waitFor();
  assert.match(await page.locator('h1').innerText(),/最后的\s*空中支援/);
  assert.equal(await page.locator('#scene').evaluate(canvas => !!canvas.getContext('webgl2')),true);
  await page.locator('#intro-audio').click();
  assert.equal(await page.locator('#intro-audio').innerText(),'音效关');
  await page.locator('#start').click();
  await advance(FIRST_DROP_AT);
  const approach = await read();
  assert.equal(approach.mode,'flight');
  assert.equal(await page.locator('#aim-text').isVisible(),true);
  if (process.env.J8_CAPTURE === '1') await capture('02_飞行.png');
  await hold(PILOT_KEYS.fire,0.55,true);
  const launched = await read();
  assert.equal(launched.player.ammo,10);
  const aim = bombTarget(approach.player);
  const [bomb] = launched.bombs;
  assert.deepEqual(bomb.aim,aim);
  assert.ok(distance(bomb.x,bomb.z,aim.x,aim.z) <= aim.radius);
  assert.equal(bomb.radius,BLAST_RADIUS);
  assert.deepEqual([bomb.startX,bomb.startY,bomb.startZ],
    [approach.player.x,approach.player.y-2,approach.player.z]);
  await advance(aim.fall,true);
  assert.ok((await read()).removed > 0);
  await page.locator('#battle-view').waitFor();
  assert.match(await page.locator('#battle-view-hit').innerText(),/压制 [1-9]/);
  if (process.env.J8_CAPTURE === '1') await capture('03_投放.png');
  await hold(PILOT_KEYS.dive,3,true);
  assert.equal((await read()).mode,'observe');
  assert.match(await page.locator('#death-title').innerText(),/坠毁/);
  assert.equal(await page.locator('body').evaluate(body => body.classList.contains('observer')),true);
  if (process.env.J8_CAPTURE === '1') await capture('04_观战.png');
  await page.keyboard.press('Escape');
  const frozen = await read();
  await advance(3);
  assert.equal((await read()).time,frozen.time);
  await page.locator('#resume').click();
  await page.locator('#watch-speed').click();
  await advance(55);
  const groundOutcome = await read();
  assert.equal(groundOutcome.mode,'result');
  assert.equal(groundOutcome.result.alive,false);
  assert.ok(groundOutcome.time > frozen.time + 6);
  assert.ok(Math.abs(groundOutcome.front - frozen.front) > .04);
  await page.locator('#menu').click();
  assert.equal((await read()).mode,'title');

  await page.locator('#start').click();
  await advance(3);
  await hold(PILOT_KEYS.dive,3);
  assert.equal((await read()).mode,'observe');
  await page.locator('#watch-speed').click();
  await advance(54);
  const defeat = await read();
  assert.equal(defeat.result.victory,false);
  assert.equal(defeat.result.alive,false);
  assert.equal(defeat.shotsFired,0);
  await page.locator('#menu').click();

  await page.locator('#start').click();
  await advance(3.9);
  const beginning = await read();
  await hold(PILOT_KEYS.right,0.8);
  const banked = await read();
  assert.ok(banked.player.yaw > beginning.player.yaw + 0.5);
  assert.ok(banked.player.bank < -.3);
  await advance(1);
  const leveled = await read();
  assert.ok(Math.abs(leveled.player.bank) < 0.01);
  assert.ok(leveled.player.yaw > banked.player.yaw && leveled.player.yaw < banked.player.yaw + 0.3);
  await hold(PILOT_KEYS.climb,1.1);
  assert.ok((await read()).player.y > banked.player.y + 13);
  await hold(PILOT_KEYS.backward,0.8);
  const slower = (await read()).player.speed;
  await hold(PILOT_KEYS.forward,0.8);
  assert.ok(slower > 0 && slower < beginning.player.speed);
  assert.ok((await read()).player.speed > beginning.player.speed);
  await page.keyboard.press('Escape');
  await page.locator('#restart').click();
  assert.ok((await read()).time < .01);
  if (process.env.J8_FULL_FLIGHT === '1') {
    await completeCampaign();
    await page.locator('#replay').click();
    await completeCampaign({ sacrifice:true });
  }
  assert.deepEqual(outgoing,[]);
  assert.deepEqual(failures,[]);
  console.log('Chrome / offline file: title, WebGL2, audio toggle, takeoff, aiming, hit, crash, observation, pause, defeat, turning, climbing, restart verified');
} finally {
  await browser.close();
}
