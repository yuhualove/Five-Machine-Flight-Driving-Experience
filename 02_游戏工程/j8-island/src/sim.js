export const MAP_SCALE = 1.7;
export const HOME = { x: -144 * MAP_SCALE, z: 294 * MAP_SCALE, radius: 83 * MAP_SCALE };
export const LIMIT = 710 * MAP_SCALE;
export const START = { x: -151 * MAP_SCALE, z: 63 * MAP_SCALE };
export const SUMMIT = { x: 119 * MAP_SCALE, z: -102 * MAP_SCALE };
export const CAPACITY = 12;
export const SORTIE_FUEL = 64;
export const RESUPPLY_ALTITUDE = 105;
export const LAUNCH_TIME = 2.7;

const DEPARTURE_RADIUS = HOME.radius + 62 * MAP_SCALE;
const OPENING_FRONT = 0.225;
const ADVANCE_DEADLINE = 45;
const RETREAT_WARNING = 12;
const WIN_FRONT = 1.014;
const SUMMIT_RADIUS = 24 * MAP_SCALE;
const CRUISE_SPEED = 94;
const MINIMUM_SPEED = 61;
const MAXIMUM_SPEED = 127;
const BANK_LIMIT = 0.67;
const TAU = 2 * Math.PI;
const AIR_CHARGE_TIME = 1.5;
const AIR_FLIGHT_TIME = 0.9;
const AIR_HIT_RADIUS = 13;

const DEFENDERS = [
  [0.31, -43], [0.32, -9], [0.34, 31, 'tank', true], [0.35, 74],
  [0.42, -65], [0.43, -30], [0.42, 10], [0.44, 48], [0.47, 94],
  [0.51, -80], [0.52, -52], [0.51, -17], [0.52, 22], [0.54, 67],
  [0.64, -67], [0.64, -28], [0.63, 5, 'tank'], [0.65, 40], [0.67, 99],
  [0.75, -77], [0.76, -37], [0.77, 3], [0.79, 63],
  [0.86, -59], [0.87, -16], [0.89, 25, 'tank', true], [0.87, 77],
  [0.98, -33], [0.99, -8], [0.97, 23], [1.01, 47],
];

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const mix = (from, to, fraction) => from + (to - from) * fraction;
export const distance = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const course = (x, z, targetX, targetZ) => Math.atan2(targetX - x, z - targetZ);

export function needsResupply(player) {
  return player.fuel <= 24 || player.ammo <= 8 || player.life <= 75;
}

export function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function coast(x, z, centerX, centerZ, width, depth) {
  const nx = (x - centerX) / width;
  const nz = (z - centerZ) / depth;
  const angle = Math.atan2(nz, nx);
  return (1 - Math.hypot(nx, nz) + 0.075 * Math.sin(5 * angle + 0.5) +
    0.055 * Math.cos(3 * angle - 0.7) + 0.026 * Math.sin(11 * angle)) * 46;
}

const hill = (x, z, cx, cz, sx, sz, top) =>
  top * Math.exp(-(((x - cx) / sx) ** 2 + ((z - cz) / sz) ** 2));

export function terrainHeight(worldX, worldZ) {
  const x = worldX / MAP_SCALE;
  const z = worldZ / MAP_SCALE;
  const main = coast(x, z, 7, -20, 241, 177);
  const skirt = clamp(main / 14, 0, 1);
  const hills = hill(x, z, -86, -83, 68, 57, 34) + hill(x, z, 115, -102, 79, 53, 49) +
    hill(x, z, 104, 52, 85, 34, 22) + hill(x, z, -144, 70, 45, 41, 8);
  const folds = Math.sin(x * 0.044 + z * 0.033) * 2.8 + Math.cos(z * 0.074 - x * 0.021) * 2;
  return Math.max(main * 0.54 + skirt * (hills + folds),
    coast(x, z, -392, -112, 57, 35) * 0.39,
    coast(x, z, 384, 51, 59, 36) * 0.44,
    coast(x, z, 300, -307, 90, 48) * 0.57,
    coast(x, z, -317, -380, 115, 41) * 0.44,
    -14);
}

export function ground(x, z) {
  return Math.max(0, terrainHeight(x,z));
}

export function route(progress, offset = 0) {
  const sine = Math.sin(progress * Math.PI);
  return {
    x: mix(START.x, SUMMIT.x, progress) + 0.58 * offset * MAP_SCALE,
    z: mix(START.z, SUMMIT.z, progress) + (sine * 23 + 0.81 * offset) * MAP_SCALE,
  };
}

export function createGame(seed = 771) {
  const game = {
    mode: 'title', time: 0, random: seeded(seed), front: OPENING_FRONT, frontHistory: [OPENING_FRONT],
    player: {
      x: HOME.x, z: 357 * MAP_SCALE, y: 8.2, yaw: 0, bank: 0, pitch: 0, speed: 0,
      vx: 0, vz: 0, vertical: 0, life: 100, fuel: SORTIE_FUEL, ammo: CAPACITY,
      dead: false, departed: false, edgeLimited: false, homeNudge: 0, launch: 0, cooldown: 0,
    },
    enemies: [], allies: [], bombs: [], shells: [], events: [], shotsFired: 0, removed: 0,
    wave: 0, waveAt: 22, sorties: 1, result: null, momentum: 0, nextId: 0, nextShellId: 0,
    lastAttack: 0, lastFront: 0, lastAdvance: 0, advanceMark: OPENING_FRONT,
    retreatRemaining: null,
  };
  for (const [progress, lane, kind, antiAir] of DEFENDERS) {
    addEnemy(game, progress, lane, kind, antiAir);
  }
  for (let index = 0; index < 21; index++) {
    const kind = index % 9 === 3 ? 'tank' : 'infantry';
    game.allies.push({ id: index, x: 0, z: 0, yaw: 0, lane: (index % 7 - 3) * 13,
      offset: Math.floor(index / 7) * 0.048, fireAt: 0.7 + game.random() * 3,
      alive: true, kind, hp: kind === 'tank' ? 124 : 54 });
  }
  updateAllies(game, 0);
  return game;
}

function addEnemy(game, progress, lane, kind = 'infantry', antiAir = false) {
  let point = route(progress, lane);
  while (Math.abs(lane) >= 5 && ground(point.x, point.z) < 2) {
    lane *= 0.8;
    point = route(progress, lane);
  }
  game.enemies.push({
    id: game.nextId++, x: point.x, z: point.z, yaw: Math.atan2(-0.79, -0.6),
    progress, lane, alive: true, kind, hp: kind === 'tank' ? 108 : 48,
    fireAt: 1 + game.random() * 3, antiAir, airAt: 0, airCharge: 0, lock: null,
  });
}

export function start(game) {
  game.mode = 'flight';
  game.events.push({ type: 'launch' });
}

export function bombTarget(player) {
  const directionX = Math.sin(player.yaw);
  const directionZ = -Math.cos(player.yaw);
  const travelPerSecond = player.speed * 0.72;
  let fall = 0.78;
  let x = player.x;
  let z = player.z;
  for (let estimate = 0; estimate < 4; estimate++) {
    x = player.x + directionX * travelPerSecond * fall;
    z = player.z + directionZ * travelPerSecond * fall;
    const clearance = player.y - ground(x, z);
    fall = clamp(Math.sqrt(Math.max(13, clearance) / 72), 0.43, 1.52);
  }
  x = player.x + directionX * travelPerSecond * fall;
  z = player.z + directionZ * travelPerSecond * fall;
  const clearance = player.y - ground(x, z);
  return { x, z, fall, radius: mix(16, 49, clamp((clearance - 12) / 106, 0, 1)) };
}

export function shoot(game) {
  const player = game.player;
  if (game.mode !== 'flight' || player.dead || player.launch < LAUNCH_TIME ||
    player.cooldown > 0 || player.ammo <= 0) return false;
  const { x, z, fall, radius } = bombTarget(player);
  const height = ground(x, z);
  const bomb = {
    id: ++game.shotsFired, x, z, height, startX: player.x, startZ: player.z,
    startY: player.y - 2, fall, age: 0, radius,
  };
  game.bombs.push(bomb);
  game.events.push({ type: 'release', bomb });
  player.ammo--;
  player.cooldown = 0.45;
  return true;
}

function explode(game, bomb) {
  let removed = 0;
  let support = 0;
  for (const enemy of game.enemies) {
    if (enemy.alive && distance(enemy.x, enemy.z, bomb.x, bomb.z) <= bomb.radius) {
      destroyUnit(game, enemy, 'enemy');
      removed++;
      support += Math.abs(enemy.progress - game.front) < 0.24 ? 0.22 : 0.11;
    }
  }
  game.removed += removed;
  game.momentum = Math.min(game.momentum + support, 0.86);
  game.events.push({ type: 'impact', x: bomb.x, z: bomb.z, y: bomb.height, removed, radius: bomb.radius });
}

function destroyUnit(game, unit, side) {
  unit.alive = false;
  unit.hp = 0;
  unit.airCharge = 0;
  unit.lock = null;
  game.events.push({ type: 'wreck', side, kind: unit.kind, x: unit.x, z: unit.z, y: ground(unit.x, unit.z) });
}

export function nearestThreat(game, from, max = 250) {
  let selected;
  let nearest = max;
  for (const enemy of game.enemies) {
    if (!enemy.alive) continue;
    const range = distance(enemy.x, enemy.z, from.x, from.z);
    if (range < nearest) {
      selected = enemy;
      nearest = range;
    }
  }
  return selected;
}

function die(game, cause) {
  const player = game.player;
  player.dead = true;
  player.life = 0;
  game.mode = 'observe';
  game.events.push({ type: 'death', cause, x: player.x, y: player.y, z: player.z });
}

function fly(game, input, dt) {
  const player = game.player;
  player.launch += dt;
  player.cooldown = Math.max(0, player.cooldown - dt);
  if (input.fire) shoot(game);
  player.homeNudge = Math.max(0, player.homeNudge - dt);
  const steer = Number(Boolean(input.right)) - Number(Boolean(input.left));
  const throttle = Number(Boolean(input.forward)) - Number(Boolean(input.backward ?? input.back));
  const lift = Number(Boolean(input.climb)) - Number(Boolean(input.dive));
  const launching = player.launch < LAUNCH_TIME;
  const speedGain = 1 - Math.exp(-3.8 * dt);
  const attitudeGain = 1 - Math.exp(-5.1 * dt);
  const speed = throttle < 0 ? MINIMUM_SPEED : throttle > 0 ? MAXIMUM_SPEED : CRUISE_SPEED;
  player.speed = mix(player.speed, launching ? 70 : speed, speedGain);

  const boundary = Math.hypot(player.x, player.z);
  if (boundary > LIMIT - 220) player.edgeLimited = true;
  if (boundary < LIMIT - 320) player.edgeLimited = false;
  const homeward = course(player.x, player.z, 0, 0);
  const difference = Math.atan2(Math.sin(homeward - player.yaw), Math.cos(homeward - player.yaw));
  const departureTurn = player.launch > 1.75 && player.launch < 3.65 ? 0.17 : 0;
  const turn = player.edgeLimited ? clamp(difference * 1.7, -1, 1) : launching ? departureTurn : steer || departureTurn;
  player.bank = mix(player.bank, -turn * BANK_LIMIT, attitudeGain);
  const turnRate = mix(1.23, 0.83, clamp((player.speed - MINIMUM_SPEED) / (MAXIMUM_SPEED - MINIMUM_SPEED), 0, 1));
  player.yaw = (player.yaw - player.bank / BANK_LIMIT * turnRate * dt + TAU) % TAU;
  player.vx = Math.sin(player.yaw) * player.speed;
  player.vz = -Math.cos(player.yaw) * player.speed;
  player.x += player.vx * dt;
  player.z += player.vz * dt;
  const launchClimb = player.launch > 1.0 ? 30 : 0;
  const vertical = launching ? launchClimb : lift * (lift > 0 ? 34 : 28);
  player.vertical = mix(player.vertical, vertical, attitudeGain);
  player.pitch = mix(player.pitch, player.vertical / 92, attitudeGain);
  player.y = clamp(player.y + player.vertical * dt, 2.5, 172);
  const targetAltitude = player.y - ground(player.x, player.z);
  const homeDist = distance(player.x, player.z, HOME.x, HOME.z);
  if (homeDist > DEPARTURE_RADIUS) player.departed = true;
  if (!launching && targetAltitude < 3.6) {
    die(game, '触地坠毁');
    return;
  }
  player.fuel = Math.max(0, player.fuel - dt);
  if (player.departed && homeDist < HOME.radius && player.y < RESUPPLY_ALTITUDE && needsResupply(player)) {
    player.fuel = SORTIE_FUEL;
    player.ammo = CAPACITY;
    player.life = 100;
    player.departed = false;
    player.homeNudge = 5;
    game.sorties++;
    game.events.push({ type: 'resupply' });
  }
  if (player.fuel === 0 || player.life <= 0) {
    die(game, player.fuel === 0 ? '燃油耗尽' : '机体受损坠毁');
  }
}

function updateAllies(game, dt) {
  for (const ally of game.allies) {
    if (!ally.alive) continue;
    const allyProgress = game.front - 0.032 - ally.offset;
    const offset = ally.lane + Math.sin(game.time * 1.5 + ally.id * 1.1) * 2.4;
    const dodge = (ally.id % 5 - 2) * 0.004;
    const target = route(allyProgress + dodge, offset);
    const easing = dt === 0 ? 1 : Math.min(1, 1.8 * dt);
    ally.x = mix(ally.x, target.x, easing);
    ally.z = mix(ally.z, target.z, easing);
    const head = route(allyProgress + 0.06, offset);
    ally.yaw = course(ally.x, ally.z, head.x, head.z);
  }
}

function aimAtPlayer(game, enemy, dt) {
  const player = game.player;
  if (!enemy.antiAir) return false;
  const fromY = ground(enemy.x, enemy.z) + 3.4;
  if (enemy.airCharge > 0) {
    enemy.airCharge = Math.max(0, enemy.airCharge - dt);
    if (enemy.airCharge > 0) return true;
    const { x: toX, y: toY, z: toZ } = enemy.lock;
    const flight = AIR_FLIGHT_TIME;
    const shell = {
      id: ++game.nextShellId, x: enemy.x, y: fromY, z: enemy.z,
      fromX: enemy.x, fromY, fromZ: enemy.z, toX, toY, toZ, age: 0, flight, side: 'enemy',
    };
    game.shells.push(shell);
    enemy.lock = null;
    enemy.airAt = game.time + 8 + game.random() * 2;
    game.events.push({ type: 'airLaunch', shell });
    return true;
  }
  if (player.dead || player.launch < LAUNCH_TIME || game.time < enemy.airAt ||
      player.y - fromY > 115 || distance(enemy.x, enemy.z, player.x, player.z) > 107 * MAP_SCALE) return false;
  enemy.airCharge = AIR_CHARGE_TIME;
  // Freeze one intercept point at warning time. Any later manoeuvre can evade it.
  const lead = AIR_CHARGE_TIME + AIR_FLIGHT_TIME;
  enemy.lock = { x: player.x + player.vx * lead, y: player.y, z: player.z + player.vz * lead };
  game.events.push({ type: 'airWarning', source: enemy.id, ...enemy.lock, seconds: AIR_CHARGE_TIME });
  return true;
}

function updateShells(game, dt) {
  const { player } = game;
  for (const shell of game.shells) {
    shell.age += dt;
    const fraction = Math.min(1, shell.age / shell.flight);
    shell.x = mix(shell.fromX, shell.toX, fraction);
    shell.y = mix(shell.fromY, shell.toY, fraction);
    shell.z = mix(shell.fromZ, shell.toZ, fraction);
    if (fraction < 1) continue;
    const hit = !player.dead && Math.hypot(player.x - shell.x, player.y - shell.y, player.z - shell.z) <= AIR_HIT_RADIUS;
    game.events.push({ type: 'airImpact', x: shell.x, y: shell.y, z: shell.z, hit });
    if (hit) {
      player.life = Math.max(0, player.life - 16);
      game.lastAttack = game.time;
      game.events.push({ type: 'hurt' });
      if (player.life === 0) die(game, '机体受损坠毁');
    }
  }
  game.shells = game.shells.filter(shell => shell.age < shell.flight);
}

function groundFire(game, shooter, opponents, side) {
  if (game.time < shooter.fireAt) return;
  const tank = shooter.kind === 'tank';
  const enemySide = side === 'enemy';
  let target;
  let range = (tank ? 114 : 88) * MAP_SCALE;
  for (const opponent of opponents) {
    if (!opponent.alive) continue;
    const gap = distance(shooter.x, shooter.z, opponent.x, opponent.z);
    if (gap < range) {
      target = opponent;
      range = gap;
    }
  }
  if (!target) return;
  shooter.fireAt = game.time + (tank ? 2.8 : 2.6) + game.random() * 1.8;
  const hitChance = clamp(0.82 - range / MAP_SCALE * 0.005, 0.28, 0.84);
  const landed = game.random() < hitChance;
  const y = ground(shooter.x, shooter.z) + (tank ? 3.4 : 2);
  game.events.push({
    type: 'tracer', heavy: tank, side, x: shooter.x, z: shooter.z, y,
    toX: target.x + (landed ? 0 : (game.random() - 0.5) * 16),
    toZ: target.z + (landed ? 0 : (game.random() - 0.5) * 16),
    toY: ground(target.x, target.z) + 1.4, life: tank ? 0.43 : 0.31,
  });
  if (!landed) return;
  const attack = tank ? 18 : 8;
  const advantage = enemySide ? 0.72 * (1 - game.momentum * 0.52) : 1 + game.momentum * 1.7;
  target.hp -= attack * advantage;
  if (target.hp <= 0) destroyUnit(game, target, enemySide ? 'ally' : 'enemy');
}

function battle(game, dt) {
  const player = game.player;
  game.momentum = Math.max(0, game.momentum - dt * 0.018);
  let pressure = 0;
  for (const enemy of game.enemies) {
    if (!enemy.alive) continue;
    if (aimAtPlayer(game, enemy, dt)) continue;
    groundFire(game, enemy, game.allies, 'enemy');
    if (enemy.progress < game.front + 0.18 && enemy.progress > game.front - 0.085) {
      const flankWeight = Math.abs(enemy.lane) > 61 ? 0.42 : 1;
      pressure += (enemy.kind === 'tank' ? 1.65 : 1) * flankWeight;
    }
  }

  let livingAllies = 0;
  for (const ally of game.allies) {
    if (!ally.alive) continue;
    livingAllies++;
    groundFire(game, ally, game.enemies, 'ally');
  }
  const neglect = game.time > 31 && game.removed === 0 ? 0.013 : 0;
  const rate = clamp(0.014 + livingAllies * 0.00031 - pressure * 0.0048 + game.momentum * 0.031 - neglect,
    -0.012, 0.044);
  const previousFront = game.front;
  const contestedSummit = game.enemies.some(enemy => enemy.alive &&
    distance(enemy.x, enemy.z, SUMMIT.x, SUMMIT.z) < SUMMIT_RADIUS);
  game.front = clamp(game.front + rate * dt, 0, contestedSummit ? 0.985 : 1.045);
  game.lastFront = (game.front - previousFront) / dt;
  if (game.front > game.advanceMark + 0.035) {
    game.advanceMark = game.front;
    game.lastAdvance = game.time;
  }
  if(game.time>=game.frontHistory.length)game.frontHistory.push(game.front);
  updateAllies(game, dt);

  if (game.time >= game.waveAt && game.wave < 3) {
    game.wave++;
    game.waveAt += 22;
    const from = clamp(game.front + 0.19, 0.46, 0.99);
    for (const lane of [-43, 15, 57]) addEnemy(game, from + game.random() * 0.045, lane);
    game.events.push({ type: 'wave' });
  }

  const victory = game.front >= WIN_FRONT && game.allies.some(ally => ally.alive &&
    distance(ally.x, ally.z, SUMMIT.x, SUMMIT.z) < SUMMIT_RADIUS);
  const advanceTimeLeft = Math.max(0, ADVANCE_DEADLINE - (game.time - game.lastAdvance));
  game.retreatRemaining = advanceTimeLeft <= RETREAT_WARNING ? advanceTimeLeft : null;
  if (victory || livingAllies === 0 || game.front <= 0.015 || advanceTimeLeft === 0) {
    game.result = { victory, alive: !player.dead, time: game.time, removed: game.removed, sorties: game.sorties };
    game.mode = 'result';
    game.events.push({ type: 'result', victory });
  }
}

export function step(game, input, dt) {
  if (game.mode !== 'flight' && game.mode !== 'observe') return;
  game.time += dt;
  if (game.mode === 'flight') fly(game, input, dt);
  for (const bomb of game.bombs) {
    bomb.age += dt;
    if (bomb.age >= bomb.fall) explode(game, bomb);
  }
  game.bombs = game.bombs.filter(bomb => bomb.age < bomb.fall);
  updateShells(game, dt);
  battle(game, dt);
}
