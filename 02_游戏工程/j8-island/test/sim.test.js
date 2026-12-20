import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BLAST_RADIUS, CAPACITY, HOME, LAUNCH_TIME, LIMIT, MAP_SCALE, RESUPPLY_ALTITUDE, SORTIE_FUEL, SUMMIT,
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
  assert.ok(game.enemies.some(enemy => enemy.alive && distance(aim.x, aim.z, enemy.x, enemy.z) < aim.radius + BLAST_RADIUS + 10));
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

test('高空扩散、低空收窄，炸弹只在真实落点附近造成伤害', () => {
  const game = fly();
  advance(game, 5);
  const { player } = game;
  const low = bombTarget({ ...player, y: 10 });
  const high = bombTarget({ ...player, y: 172 });
  assert.equal(low.radius, 3);
  assert.ok(high.radius >= 49);
  assert.ok(distance(low.x, low.z, player.x, player.z) < distance(high.x, high.z, player.x, player.z));

  player.y = 172;
  advance(game, 0.5, { right: true });
  const aim = bombTarget(player);
  const { x, y, z } = player;
  const [inner, tank, outer] = game.enemies;
  game.enemies = [inner, tank, outer];
  game.battle.groups.length = 0;
  game.battle.reserves.length = 0;
  for (const ally of game.allies) ally.fireAt = Infinity;
  for (const enemy of game.enemies) enemy.fireAt = Infinity;
  const events = advance(game, frame, { right: true, fire: true });
  const { bomb } = events.find(event => event.type === 'release');
  assert.deepEqual(bomb.aim, aim);
  assert.deepEqual([bomb.startX, bomb.startY, bomb.startZ], [x, y - 2, z]);
  assert.notEqual(player.x, x);
  assert.ok(distance(aim.x, aim.z, bomb.x, bomb.z) > BLAST_RADIUS);
  assert.ok(distance(aim.x, aim.z, bomb.x, bomb.z) <= aim.radius);
  assert.equal(bomb.radius, BLAST_RADIUS);
  Object.assign(inner, { x: bomb.x, z: bomb.z, alive: true });
  Object.assign(tank, { x: bomb.x + 12, z: bomb.z, alive: true, kind: 'tank', hp: 108, maxHp: 108 });
  Object.assign(outer, { x: aim.x, z: aim.z, alive: true });
  const outerHP = outer.hp;
  assert.equal(shoot(game), false);
  assert.equal(player.ammo, CAPACITY - 1);

  player.fuel = frame / 2;
  const aftermath = advance(game, 2);
  const impact = aftermath.find(event => event.type === 'impact');
  assert.deepEqual(types(aftermath).filter(type => type === 'death' || type === 'impact'), ['death', 'impact']);
  assert.deepEqual([impact.x, impact.z, impact.radius, impact.removed, impact.wounded],
    [bomb.x, bomb.z, BLAST_RADIUS, 1, 1]);
  assert.equal(inner.alive, false);
  assert.ok(tank.alive && tank.hp < tank.maxHp);
  assert.equal(outer.hp, outerHP);
  assert.equal(shoot(game), false);
});

test('近地火力会间歇扫射和累积轻伤，远离或拉高可避开', () => {
  for (const clearance of [20, 75]) {
    const game = fly();
    advance(game, 5);
    const enemy = game.enemies.find(unit => unit.kind === 'infantry');
    game.enemies = [enemy];
    game.battle.groups.length = 0;
    game.battle.reserves.length = 0;
    for (const ally of game.allies) ally.fireAt = Infinity;
    const events = [];
    let timeOfFirstBurst;
    for (let frameIndex = 0; frameIndex < 90; frameIndex++) {
      Object.assign(game.player, { x: enemy.x, z: enemy.z + 18, y: ground(enemy.x, enemy.z) + clearance });
      const tick = advance(game, frame);
      events.push(...tick);
      if (tick.some(event => event.antiAir)) timeOfFirstBurst ??= game.time;
      if (timeOfFirstBurst && game.time > timeOfFirstBurst + 0.9) assert.ok(!tick.some(event => event.antiAir));
    }
    const hits = events.filter(event => event.type === 'hurt');
    if (clearance < 25) {
      assert.ok(events.filter(event => event.antiAir).length >= 3);
      assert.ok(hits.length >= 1 && hits.every(hit => hit.light && hit.damage === 2));
      assert.equal(game.player.life, 100 - 2 * hits.length);
    } else {
      assert.equal(hits.length, 0);
      assert.equal(events.some(event => event.antiAir), false);
    }
  }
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
