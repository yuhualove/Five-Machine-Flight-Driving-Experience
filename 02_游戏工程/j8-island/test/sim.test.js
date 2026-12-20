import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAPACITY, HOME, LAUNCH_TIME, LIMIT, MAP_SCALE, RESUPPLY_ALTITUDE, SORTIE_FUEL, SUMMIT,
  bombTarget, createGame, distance, ground, needsResupply, shoot, start, step,
} from '../src/sim.js';

const frame = 1 / 60;

function fly() {
  const game = createGame();
  start(game);
  return game;
}

function advance(game, seconds, keys = {}, stop = () => false) {
  const events = [];
  const finalTick = Math.round((game.time + seconds) / frame);
  for (let tick = Math.round(game.time / frame); tick < finalTick && !game.result; tick++) {
    step(game, typeof keys === 'function' ? keys(tick) : keys, frame);
    events.push(...game.events.splice(0));
    if (stop(game, events)) break;
  }
  return events;
}

const types = events => events.map(event => event.type);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.001, `${actual} ≈ ${expected}`);
const angle = (start, end) => Math.atan2(Math.sin(end - start), Math.cos(end - start));

// Timing is measured from the start click in normal play, using only player inputs.
const firstSortie = [
  ['fire', 7.25, 9.4], ['left', 9.4, 12.7],
];
const secondSortie = [
  ['left', 19, 21.85], ['climb', 19, 21.5], ['fire', 24.2, 28.6],
];

function schedule(ranges) {
  return tick => Object.fromEntries(ranges
    .filter(([, from, to]) => tick >= Math.round(from / frame) && tick < Math.round(to / frame))
    .map(([key]) => [key, true]));
}

test('标题暂停，点击开始后自动离舰并持续飞近前线', () => {
  const game = createGame();
  const { x, y, z } = game.player;
  advance(game, 1, { fire: true });
  assert.equal(game.mode, 'title');
  assert.equal(game.time, 0);

  start(game);
  assert.ok(types(advance(game, 1)).includes('launch'));
  assert.ok(game.player.y < y + 1);
  assert.ok(game.player.z < z);
  assert.equal(shoot(game), false);

  advance(game, 5);
  assert.equal(game.mode, 'flight');
  assert.ok(game.player.x > x);
  assert.ok(game.player.speed > 80);
  assert.ok(game.player.launch > LAUNCH_TIME);
  assert.ok(game.player.y > y + 20);
  const { y: settledY, z: settledZ } = game.player;
  advance(game, 1.5);
  near(game.player.y, settledY);
  assert.ok(game.player.z < settledZ - 110);
  advance(game, 0.3);
  const aim = bombTarget(game.player);
  assert.ok(game.enemies.some(enemy => enemy.alive && distance(aim.x, aim.z, enemy.x, enemy.z) < aim.radius));
});

test('W/S 改变前飞速度，A/D 压翼转向，松手恢复巡航和水平翼面', () => {
  const games = Array.from({ length: 7 }, () => fly());
  for (const game of games) advance(game, 5);
  const [cruise, faster, slower, left, right, up, down] = games;
  const initial = { ...cruise.player };
  advance(cruise, 1);
  advance(faster, 1, { forward: true });
  advance(slower, 1, { backward: true });
  advance(left, 1, { left: true });
  advance(right, 1, { right: true });
  advance(up, 1, { climb: true });
  advance(down, 1, { dive: true });

  assert.ok(faster.player.z < cruise.player.z && cruise.player.z < slower.player.z && slower.player.z < initial.z);
  assert.ok(faster.player.speed > cruise.player.speed && cruise.player.speed > slower.player.speed && slower.player.speed > 50);
  assert.ok(left.player.x < cruise.player.x && right.player.x > cruise.player.x);
  assert.ok(angle(initial.yaw, left.player.yaw) < -0.6 && angle(initial.yaw, right.player.yaw) > 0.6);
  assert.ok(left.player.bank > 0 && right.player.bank < 0);
  assert.ok(up.player.y > initial.y && down.player.y < initial.y);
  const releasedHeading = right.player.yaw;
  advance(right, 2);
  advance(faster, 2, {}, ({ player }) => Math.abs(player.speed - cruise.player.speed) < 0.03);
  assert.ok(Math.abs(right.player.bank) < 0.002);
  assert.ok(angle(releasedHeading, right.player.yaw) < 0.3);
  assert.ok(Math.abs(faster.player.speed - cruise.player.speed) < 0.1);
});

test('战区边界平滑回转，入界后恢复手动航向', () => {
  const game = fly();
  advance(game, 5);
  advance(game, 20, { forward: true }, ({ player }) => player.edgeLimited);
  const { player } = game;
  assert.equal(player.edgeLimited, true);
  assert.ok(Math.hypot(player.x, player.z) < LIMIT);
  const entryYaw = player.yaw;
  let farthest = 0;
  advance(game, 9, { forward: true }, () => {
    farthest = Math.max(farthest, Math.hypot(player.x, player.z));
    return !player.edgeLimited;
  });
  assert.equal(player.edgeLimited, false);
  assert.ok(farthest < LIMIT);
  assert.ok(Math.abs(angle(entryYaw, player.yaw)) > 1.5);
  const inboundYaw = player.yaw;
  advance(game, 0.7, { left: true });
  assert.ok(angle(inboundYaw, player.yaw) < -0.2);
});

test('投放冻结按键时的圈心和半径，圈外单位安全，飞机移动也不偏移', () => {
  const game = fly();
  advance(game, 5);
  const { player } = game;
  const low = bombTarget({ ...player, y: 16 });
  const high = bombTarget({ ...player, y: 160 });
  assert.ok(distance(low.x, low.z, player.x, player.z) < distance(high.x, high.z, player.x, player.z));
  assert.ok(high.radius - low.radius > 16);
  const faster = bombTarget({ ...player, y: 160, speed: player.speed + 22 });
  assert.ok(distance(faster.x, faster.z, player.x, player.z) > distance(high.x, high.z, player.x, player.z));

  advance(game, 0.5, { right: true });
  const aim = bombTarget(player);
  const { x, y, z } = player;
  assert.ok(aim.x > x && aim.z < z);
  const [inner, outer] = game.enemies;
  game.enemies = [inner, outer];
  for (const ally of game.allies) ally.fireAt = Infinity;
  for (const [enemy, offset] of [[inner, -0.1], [outer, 0.1]]) {
    Object.assign(enemy, { x: aim.x + aim.radius + offset, z: aim.z, alive: true, fireAt: Infinity });
  }
  const events = advance(game, frame, { right: true, fire: true });
  const { bomb } = events.find(event => event.type === 'release');
  assert.deepEqual([bomb.x, bomb.z, bomb.startX, bomb.startY, bomb.startZ, bomb.radius],
    [aim.x, aim.z, x, y - 2, z, aim.radius]);
  assert.notEqual(player.x, x);
  assert.equal(shoot(game), false);
  assert.equal(player.ammo, CAPACITY - 1);

  player.fuel = frame / 2;
  const aftermath = advance(game, 2);
  const impact = aftermath.find(event => event.type === 'impact');
  assert.deepEqual(types(aftermath).filter(type => type === 'death' || type === 'impact'), ['death', 'impact']);
  assert.deepEqual([impact.x, impact.z, impact.radius, impact.removed], [aim.x, aim.z, aim.radius, 1]);
  assert.equal(inner.alive, false);
  assert.equal(outer.alive, true);
  assert.equal(shoot(game), false);
});

test('符合离舰、低空和资源缺口条件才补给，同圈停留不能重复计架次', () => {
  const game = fly();
  advance(game, 5);
  const { player } = game;
  Object.assign(player, { x: HOME.x, z: HOME.z, y: 40, ammo: 8, departed: false });
  assert.equal(needsResupply(player), true);
  advance(game, frame);
  assert.equal(game.sorties, 1);
  player.departed = true;
  player.y = RESUPPLY_ALTITUDE + 1;
  advance(game, frame);
  assert.equal(game.sorties, 1);
  player.y = RESUPPLY_ALTITUDE - 1;
  player.ammo = CAPACITY;
  assert.equal(needsResupply(player), false);
  advance(game, frame);
  assert.equal(game.sorties, 1);

  player.ammo = 8;
  player.life = 64;
  const events = advance(game, frame);
  assert.ok(types(events).includes('resupply'));
  assert.deepEqual([game.sorties, player.ammo, player.fuel, player.life], [2, CAPACITY, SORTIE_FUEL, 100]);
  player.ammo = 8;
  assert.ok(!types(advance(game, 0.6)).includes('resupply'));
  assert.equal(game.sorties, 2);
});

test('防空先锁定再发射，直飞会中弹，压翼可躲避，只在弹体到达时按距离判伤', () => {
  for (const dodge of [false, true]) {
    const game = fly();
    const tank = game.enemies.find(enemy => enemy.antiAir);
    game.enemies = [tank];
    for (const ally of game.allies) ally.fireAt = Infinity;
    const { player } = game;
    advance(game, 5);
    Object.assign(player, { x: tank.x, y: 70, z: tank.z + 32 });
    const warning = advance(game, frame).find(event => event.type === 'airWarning');
    assert.equal(warning.seconds, 1.5);
    assert.deepEqual(tank.lock, { x: warning.x, y: warning.y, z: warning.z });
    assert.ok(tank.airCharge > 0);
    assert.equal(game.shells.length, 0);
    assert.equal(player.life, 100);

    advance(game, 1, {}, (_, collected) => collected.some(event => event.type === 'airLaunch'));
    assert.equal(game.shells.length, 0);
    assert.equal(player.life, 100);
    advance(game, 1, {}, ({ shells }) => shells.length > 0);
    const [shell] = game.shells;
    assert.deepEqual([shell.toX, shell.toY, shell.toZ], [warning.x, warning.y, warning.z]);
    assert.equal(player.life, 100);

    const tickBeforeImpact = Math.ceil((shell.flight - shell.age) / frame) - 1;
    advance(game, tickBeforeImpact * frame, dodge ? { right: true } : {});
    assert.equal(player.life, 100);
    const impact = advance(game, 2 * frame).find(event => event.type === 'airImpact');
    assert.equal(impact.hit, !dodge);
    assert.equal(player.life, dodge ? 100 : 84);
    assert.equal(game.shells.length, 0);
  }
});

test('真实按键两次出击可取胜，飞机坠毁后友军仍可攻顶', () => {
  for (const sacrifice of [false, true]) {
    const game = fly();
    const first = advance(game, 19, schedule(firstSortie));
    const firstHits = game.removed;
    assert.ok(firstHits > 0);
    assert.equal(types(first).filter(type => type === 'resupply').length, 1);
    assert.equal(game.sorties, 2);
    assert.equal(game.player.ammo, CAPACITY);
    assert.ok(distance(game.player.x, game.player.z, HOME.x, HOME.z) < HOME.radius);

    const second = advance(game, 32, schedule(sacrifice ? [...secondSortie, ['dive', 28.85, 36]] : secondSortie));
    assert.equal(game.mode, 'result');
    assert.deepEqual([game.result.victory, game.result.alive, game.result.sorties], [true, !sacrifice, 2]);
    assert.ok(game.result.removed > firstHits);
    assert.ok(game.front >= 1);
    assert.ok(game.allies.some(ally => ally.alive && distance(ally.x, ally.z, SUMMIT.x, SUMMIT.z) < 24 * MAP_SCALE));
    if (sacrifice) {
      assert.ok(types(second).indexOf('death') < types(second).indexOf('result'));
      assert.ok(types(second).includes('death'));
    }
  }
});

test('地面双方实际交火减员，无空中支援最终显示倒计时并撤退', () => {
  const game = fly();
  const events = advance(game, 30);
  assert.equal(game.retreatRemaining, null);
  assert.ok(game.enemies.some(enemy => !enemy.alive));
  assert.ok(game.allies.some(ally => !ally.alive));

  const beforeRetreat = advance(game, 60, {}, ({ retreatRemaining }) => retreatRemaining != null);
  assert.ok(game.retreatRemaining > 0 && game.retreatRemaining <= 12);
  const resultEvents = advance(game, 30);
  assert.equal(game.mode, 'result');
  assert.equal(game.result.victory, false);
  assert.equal(game.result.removed, 0);
  assert.ok(game.result.time < 90);
  assert.ok(types([...events, ...beforeRetreat]).includes('wave'));
  assert.equal(types(resultEvents).filter(type => type === 'result').length, 1);

  const { time, front } = game;
  assert.deepEqual(advance(game, 3, { fire: true }), []);
  assert.equal(game.time, time);
  assert.equal(game.front, front);
});

test('过半战线与受红军控制的山顶都不会被当成夺旗', () => {
  const game = fly();
  assert.ok(game.enemies.some(enemy => distance(enemy.x, enemy.z, SUMMIT.x, SUMMIT.z) < 20 * MAP_SCALE));
  game.front = 1.014;
  advance(game, frame);
  assert.equal(game.mode, 'flight');
  assert.ok(game.front < 1);
  game.time = 182;
  game.front = 0.8;
  game.advanceMark = game.front;
  advance(game, frame);
  assert.equal(game.mode, 'result');
  assert.equal(game.result.victory, false);
});
