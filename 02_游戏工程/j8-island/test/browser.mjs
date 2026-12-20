import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPilot } from './pilot-input.js';

const project = fileURLToPath(new URL('../',import.meta.url));
const out = resolve(project,'artifacts');
const html = process.argv[2] ? resolve(process.argv[2]) : resolve(project,'../../03_试玩包/歼8海岛战役.html');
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

function keysFor(player) {
  const common = { left:'KeyA',right:'KeyD',fire:'Space' };
  return 'vx' in player ? { ...common,climb:'ArrowUp',dive:'ArrowDown',forward:'KeyW',backward:'KeyS' }
    : { ...common,climb:'KeyW',dive:'KeyS' };
}

async function applyKeys(controls,input,pressed) {
  for (const [name,key] of Object.entries(controls)) {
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
  const plan = createPilot(sacrifice ? { sacrificeAt:101,sacrificeFront:.72 } : {});
  const pressed = new Set();
  let game = await read();
  const controls = keysFor(game.player);
  // Each decision reads the current state and sends only the same key events as a player.
  for (let tick = 0; tick < 1420 && !game.result; tick++) {
    await applyKeys(controls,plan(game),pressed);
    game = await page.evaluate(() => {
      j8Verify.advance(8/60,false);
      return j8Verify.read();
    });
  }
  for (const key of pressed) await page.keyboard.up(key);
  assert.ok(game.result?.victory,JSON.stringify(game.result));
  const expectedSurvival = !sacrifice;
  assert.equal(game.result.alive,expectedSurvival);
  assert.ok(game.result.sorties >= 2 && game.result.sorties <= 3);
  assert.match(await page.locator('#result-copy').innerText(),expectedSurvival ? /保持飞行/ : /已坠毁/);
  console.log(`Chrome / ${expectedSurvival ? 'survival' : 'after a crash'}: ${game.result.time.toFixed(1)} s, ${game.result.sorties} sorties, ${game.result.removed} cleared`);
}

async function aimForFirstShot() {
  let game = await read();
  const controls = keysFor(game.player);
  const pressed = new Set();
  const plan = createPilot();
  let hot = false;
  for (let tick = 0; tick < 95; tick++) {
    const input = plan(game);
    if (input.fire) {
      hot = true;
      break;
    }
    await applyKeys(controls,input,pressed);
    await advance(8/60);
    game = await read();
  }
  for (const key of pressed) await page.keyboard.up(key);
  assert.ok(hot,'the first approach should find a valid drop');
}

try {
  await page.goto(url + '?verify=1');
  await page.locator('#start').waitFor();
  assert.match(await page.locator('h1').innerText(),/最后的\s*空中支援/);
  assert.equal(await page.locator('#scene').evaluate(canvas => !!canvas.getContext('webgl2')),true);
  await page.locator('#intro-audio').click();
  assert.equal(await page.locator('#intro-audio').innerText(),'音效关');
  await page.locator('#start').click();
  const translation = 'vx' in (await read()).player;
  const controls = keysFor((await read()).player);
  if (translation) await aimForFirstShot();
  else await advance(6);
  assert.equal((await read()).mode,'flight');
  assert.equal(await page.locator('#aim-text').isVisible(),true);
  if (process.env.J8_CAPTURE === '1') await capture('02_飞行.png');
  await hold('Space',.18,true);
  assert.equal((await read()).player.ammo,11);
  await advance(translation ? .49 : .90,true);
  assert.ok((await read()).removed > 0);
  await page.locator('#toast.on').waitFor();
  assert.match(await page.locator('#toast').innerText(),/命中/);
  if (process.env.J8_CAPTURE === '1') await capture('03_投放.png');
  await hold(controls.dive,translation ? 5.2 : 2.8,true);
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
  await hold(controls.dive,3);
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
  await hold(controls.right,.54);
  const banked = await read();
  if (translation) assert.ok(banked.player.x > beginning.player.x + 12);
  else assert.ok(banked.player.yaw > beginning.player.yaw + .4);
  assert.ok(banked.player.bank < -.3);
  await hold(controls.climb,1.1);
  assert.ok((await read()).player.y > banked.player.y + 13);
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
