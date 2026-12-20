import { MAP_SCALE, SUMMIT, clamp, course, distance, ground, route } from './sim.js';

const RETREAT_DEADLINE = 45;
const RETREAT_WARNING = 12;
const WIN_FRONT = 1.014;
const FORMATION_SPACING = 8;

const STRATEGIES = ['hold', 'flank', 'counter'];
const ALLIED_GROUPS = [
  { size: 5, lane: -34, behind: 0.055 }, { size: 5, lane: 2, behind: 0.026 },
  { size: 5, lane: 36, behind: 0.081 }, { size: 6, lane: -7, behind: 0.148 },
];
const ENEMY_GROUPS = [
  { size: 6, progress: 0.43, lane: -29, role: 'line' },
  { size: 5, progress: 0.47, lane: 48, role: 'wing' },
  { size: 5, progress: 0.68, lane: -60, role: 'line' },
  { size: 5, progress: 0.995, lane: 2, role: 'guard' },
];

export function initBattle(game) {
  const random = game.tacticsRandom;
  const strategy = STRATEGIES[Math.floor(random() * STRATEGIES.length)];
  const flank = random() < 0.5 ? -1 : 1;
  const groups = [];

  function deploy(units, plan, side) {
    const group = {
      id: groups.length, side, role: plan.role, progress: plan.progress, lane: plan.lane,
      homeProgress: plan.progress, homeLane: plan.lane, behind: plan.behind, size: units.length,
    };
    groups.push(group);
    for (const [slot, unit] of units.entries()) {
      unit.groupId = group.id;
      unit.formationSlot = slot;
      moveUnit(unit, group, 0);
    }
    return group;
  }

  let cursor = 0;
  for (const plan of ALLIED_GROUPS) {
    deploy(game.allies.slice(cursor, cursor + plan.size), { ...plan, progress: game.front - plan.behind }, 'ally');
    cursor += plan.size;
  }

  cursor = 0;
  for (const plan of ENEMY_GROUPS) {
    const jitter = plan.role === 'guard' ? 0 : (random() - 0.5) * 0.022;
    deploy(game.enemies.slice(cursor, cursor + plan.size), {
      ...plan, progress: plan.progress + jitter, lane: plan.lane + jitter * 150,
    }, 'enemy');
    cursor += plan.size;
  }

  const reserves = [game.enemies.slice(cursor, cursor + 5), game.enemies.slice(cursor + 5)];
  game.enemies.length = cursor;
  game.battle = { groups, reserves, strategy, flank, initialEnemyCount: cursor, lastWave: 0 };
}

function moveUnit(unit, group, dt) {
  const origin = route(group.progress, group.lane);
  const ahead = route(group.progress + 0.02, group.lane);
  const yaw = course(origin.x, origin.z, ahead.x, ahead.z);
  const direction = group.side === 'enemy' ? -1 : 1;
  const lateral = (unit.formationSlot % 3 - 1) * FORMATION_SPACING;
  const depth = (unit.formationSlot < 3 ? 0.5 : -0.5) * FORMATION_SPACING * direction;
  const x = origin.x + Math.cos(yaw) * lateral + Math.sin(yaw) * depth;
  const z = origin.z + Math.sin(yaw) * lateral - Math.cos(yaw) * depth;
  const dx = x - unit.x;
  const dz = z - unit.z;
  const gap = Math.hypot(dx,dz);
  const fraction = dt === 0 ? 1 : Math.min(1,(unit.kind === 'tank' ? 28 : 32) * dt / Math.max(0.001,gap));
  unit.x += dx * fraction;
  unit.z += dz * fraction;
  unit.progress = group.progress + depth / (310 * MAP_SCALE);
  unit.lane = group.lane + lateral / MAP_SCALE;
  if (gap > 0.5 || dt === 0) {
    unit.yaw = dt === 0 ? yaw + (direction < 0 ? Math.PI : 0) : course(0,0,dx,dz);
  }
}

function moveGroups(game, dt) {
  const { groups, strategy, flank } = game.battle;
  for (const group of groups) {
    let progress = group.homeProgress;
    let lane = group.homeLane;
    let step = 0.032;
    if (group.side === 'ally') {
      progress = clamp(game.front - group.behind, 0.02, 1.023);
      lane *= clamp((1.055 - game.front) / 0.24, 0.12, 1);
      step = 0.064;
    } else if (group.role === 'guard') {
      lane += Math.sin(game.time * 0.28) * 4;
    } else if (group.role === 'reserve') {
      progress = clamp(game.front + (strategy === 'counter' ? 0.035 : 0.095), 0.28, 0.91);
      lane = Math.sign(group.homeLane) * (strategy === 'flank' ? 45 : 26);
      step = 0.049;
    } else if (group.role === 'wing') {
      const forward = strategy === 'flank' ? 0.075 : 0.16;
      progress = clamp(game.front + forward, 0.34, 0.84);
      lane += flank * (strategy === 'flank' ? 24 : 7) * Math.sin(game.time * 0.25);
    } else {
      const isPressed = game.momentum > 0.35 && game.front + 0.055 > group.homeProgress;
      if (isPressed) {
        progress = clamp(game.front + 0.135, group.homeProgress, 0.9);
      } else if (strategy === 'counter') {
        progress = clamp(game.front + 0.085, group.homeProgress - 0.12, group.homeProgress + 0.09);
      }
      lane += Math.sin(game.time * 0.25 + group.id) * 4;
    }
    group.progress += clamp(progress - group.progress, -step * dt, step * dt);
    group.lane += clamp(lane - group.lane, -16 * dt, 16 * dt);
  }
  for (const units of [game.allies, game.enemies]) {
    for (const unit of units) {
      if (unit.alive && groups[unit.groupId]) moveUnit(unit, groups[unit.groupId], dt);
    }
  }
}

function callReserves(game) {
  const { groups, reserves, strategy, flank } = game.battle;
  const units = reserves[game.wave];
  if (!units?.length) return;
  const { time, front } = game;
  const losses = game.battle.initialEnemyCount - game.enemies.filter(enemy => enemy.alive).length + game.wave * 5;
  const first = game.wave === 0;
  const eligible = first ? time >= 10 && (front >= 0.43 || losses >= 5 || time >= 27)
    : time - game.battle.lastWave >= 10 && (front >= 0.69 || losses >= 13 || time >= 47);
  if (!eligible) return;

  const direction = first ? flank : -flank;
  const fromBehind = strategy === 'counter' && !first;
  const progress = clamp(front + (fromBehind ? 0.28 : 0.12), 0.39, 0.99);
  let lane = direction * (fromBehind ? 56 : 106);
  let entry = route(progress,lane);
  while (Math.abs(lane) > 34 && ground(entry.x,entry.z) < 3) {
    lane *= 0.88;
    entry = route(progress,lane);
  }

  const group = { id: groups.length, side: 'enemy', role: 'reserve', progress, lane,
    homeProgress: progress, homeLane: lane, size: units.length };
  groups.push(group);
  for (const [slot, enemy] of units.entries()) {
    enemy.groupId = group.id;
    enemy.formationSlot = slot;
    enemy.fireAt = time + 0.8 + game.tacticsRandom() * 1.8;
    moveUnit(enemy,group,0);
    game.enemies.push(enemy);
  }
  reserves[game.wave] = [];
  game.wave++;
  game.battle.lastWave = time;
  game.events.push({ type: 'wave', ...entry, direction: fromBehind ? '山后' : direction < 0 ? '西侧' : '东侧' });
}

export function updateBattle(game, dt, { aimAtPlayer, groundFire }) {
  game.momentum = Math.max(0, game.momentum - dt * 0.016);
  callReserves(game);
  moveGroups(game,dt);

  let pressure = 0;
  for (const enemy of game.enemies) {
    if (!enemy.alive || aimAtPlayer(game,enemy,dt)) continue;
    groundFire(game,enemy,game.allies,'enemy');
    if (enemy.progress > game.front - 0.11 && enemy.progress < game.front + 0.205) {
      const flankWeight = Math.abs(enemy.lane) > 65 ? 0.48 : 1;
      pressure += (enemy.kind === 'tank' ? 1.55 : 1) * flankWeight;
    }
  }
  let livingAllies = 0;
  for (const ally of game.allies) {
    if (!ally.alive) continue;
    livingAllies++;
    groundFire(game,ally,game.enemies,'ally');
  }

  const unsupported = game.time > 31 && game.removed === 0 ? 0.017 : 0;
  const rate = clamp(0.0165 + livingAllies * 0.00038 - pressure * 0.0035 + game.momentum * 0.044 - unsupported,
    -0.012,0.046);
  const summitRadius = 24 * MAP_SCALE;
  const nearSummit = unit => unit.alive && distance(unit.x,unit.z,SUMMIT.x,SUMMIT.z) < summitRadius;
  const contested = game.enemies.some(nearSummit);
  const previous = game.front;
  game.front = clamp(game.front + rate * dt,0,contested ? 0.985 : 1.045);
  game.lastFront = (game.front - previous) / dt;
  if (game.front >= game.advanceMark + 0.035) {
    game.advanceMark = game.front;
    game.lastAdvance = game.time;
  }

  const victory = !contested && game.front >= WIN_FRONT && game.allies.some(nearSummit);
  const advanceTimeLeft = Math.max(0,RETREAT_DEADLINE - (game.time - game.lastAdvance));
  game.retreatRemaining = advanceTimeLeft <= RETREAT_WARNING ? advanceTimeLeft : null;
  if (victory || livingAllies === 0 || game.front <= 0.015 || advanceTimeLeft === 0) {
    game.result = { victory, alive: !game.player.dead, time: game.time, removed: game.removed, sorties: game.sorties };
    game.mode = 'result';
    game.events.push({ type: 'result', victory });
  }
}
