import { bombTarget, BOMB_OFFSET, distance, HOME, LAUNCH_TIME } from '../src/sim.js';

export const PILOT_TICK = 8 / 60;

export function createPilot({ sacrificeAt = Infinity, sacrificeFront = Infinity } = {}) {
  const translation = createTranslationPilot(sacrificeAt,sacrificeFront);
  let returning = false;
  let sorties = 1;
  let targetId;
  return game => {
    if ('vx' in game.player) return translation(game);
    const { player } = game;
    const input = { forward: false, backward: false, climb: false, dive: false,
      left: false, right: false, fire: false };
    if (player.launch < LAUNCH_TIME || player.dead) return input;
    if (game.time >= sacrificeAt) return { ...input, dive: true };

    if (sorties !== game.sorties) {
      sorties = game.sorties;
      returning = false;
      targetId = undefined;
    }
    if (player.fuel < 18 || player.ammo < 2 || player.life < 49) returning = true;

    const targetAltitude = returning ? 82 : 160;
    const stopY = player.y + player.vertical * 0.13;
    input.climb = stopY < targetAltitude - 2;
    input.dive = stopY > targetAltitude + 2;

    let destination = HOME;
    if (!returning) {
      const aim = bombTarget(player);
      const active = game.enemies.filter(enemy => enemy.alive && !game.bombs.some(bomb =>
        distance(enemy.x, enemy.z, bomb.x, bomb.z) <= bomb.radius));
      let target = active.find(enemy => enemy.id === targetId);
      if (!target) {
        let bestCost = Infinity;
        for (const candidate of active) {
          const neighbors = active.filter(enemy => distance(enemy.x, enemy.z, candidate.x, candidate.z) < 29).length;
          const travel = distance(aim.x, aim.z, candidate.x, candidate.z);
          const cost = travel + Math.max(0, candidate.progress - game.front - 0.2) * 140 - neighbors * 24;
          if (cost < bestCost) {
            bestCost = cost;
            target = candidate;
          }
        }
      }
      if (target) {
        targetId = target.id;
        destination = { x: target.x, z: target.z + BOMB_OFFSET };
        input.fire = distance(target.x, target.z, aim.x, aim.z) < aim.radius - 4;
      } else {
        destination = { x: player.x, z: player.z };
      }
    }

    const dx = destination.x - player.x - player.vx * 0.13;
    const dz = destination.z - player.z - player.vz * 0.13;
    input.right = dx > 6;
    input.left = dx < -6;
    input.forward = dz < -6;
    input.backward = dz > 6;
    return input;
  };
}

function createTranslationPilot(sacrificeAt,sacrificeFront) {
  let returning = false;
  let diving = false;
  return game => {
    const player = game.player;
    const input = { climb:false,dive:false,left:false,right:false,forward:false,backward:false,fire:false };
    if (game.time >= sacrificeAt || game.front >= sacrificeFront) diving = true;
    if (diving) return { ...input,dive:true };
    if (player.launch < 2.7) return input;
    if (player.homeNudge > 4.6) returning = false;
    if (player.ammo <= 4 || player.fuel <= 19) returning = true;
    const altitude = returning ? 84 : 132;
    input.climb = player.y < altitude - 1.8;
    input.dive = player.y > altitude + 1.8;
    const aim = bombTarget(player);
    const enemyPositions = game.enemies.filter(enemy => enemy.alive);
    const enemies = enemyPositions.filter(enemy => !game.bombs.some(bomb =>
      distance(enemy.x,enemy.z,bomb.x,bomb.z) < bomb.radius - 2));
    const nearby = enemies.filter(enemy => distance(enemy.x,enemy.z,aim.x,aim.z) < aim.radius - 3);
    let target = HOME;
    if (!returning) {
      const reserve = 24;
      const plans = enemies.map(enemy => {
        const group = enemies.filter(candidate => distance(enemy.x,enemy.z,candidate.x,candidate.z) < reserve);
        const x = group.reduce((total,candidate) => total + candidate.x,0) / group.length;
        const z = group.reduce((total,candidate) => total + candidate.z,0) / group.length;
        const priority = (Math.abs(enemy.progress-game.front)*102) + distance(aim.x,aim.z,x,z) - group.length*24;
        return { x,z,priority };
      });
      plans.sort((a,b) => a.priority - b.priority);
      const plan = plans[0];
      if (plan) target = { x: plan.x + player.x - aim.x,z: plan.z + player.z - aim.z };
      input.fire = nearby.length > 0 && player.cooldown < .001;
    }
    const dx = target.x - player.x - player.vx * .13;
    const dz = target.z - player.z - player.vz * .13;
    input.right = dx > 4.3;
    input.left = dx < -4.3;
    input.backward = dz > 4.3;
    input.forward = dz < -4.3;
    return input;
  };
}
