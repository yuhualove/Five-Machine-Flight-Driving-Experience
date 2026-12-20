import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, start, step } from '../src/sim.js';
import { createPilot, PILOT_TICK } from './pilot-input.js';

function play(input) {
  const game = createGame();
  const events = [];
  start(game);
  const framesPerInput = Math.round(PILOT_TICK * 60);
  for (let tick = 0; tick < 90 / PILOT_TICK && !game.result; tick++) {
    const keys = input(game);
    for (let frame = 0; frame < framesPerInput && !game.result; frame++) {
      step(game, keys, 1 / 60);
      events.push(...game.events.splice(0));
    }
  }
  return { game,events };
}

test('首轮沿默认航向命中，返航补给后再出击，友军夺取山头', () => {
  const { game,events } = play(createPilot());
  assert.deepEqual([game.result.victory,game.result.alive],[true,true]);
  assert.equal(game.result.sorties, 2);
  const resupply = events.findIndex(event => event.type === 'resupply');
  assert.ok(resupply > 0);
  assert.ok(events.slice(0, resupply).some(event => event.type === 'impact' && event.removed > 0));
  assert.ok(events.slice(resupply + 1).some(event => event.type === 'impact' && event.removed > 0));
  console.log(`存活胜利，${game.result.time.toFixed(1)} 秒，${game.result.sorties} 次出击，清除 ${game.result.removed} 处火力`);
});

test('飞行员坠毁后，已压制的地面防线未恢复，友军继续推进直到胜利', () => {
  const { game,events } = play(createPilot({ sacrifice: true }));
  const death = events.findIndex(event => event.type === 'death');
  assert.ok(death > 0);
  assert.deepEqual([game.result.victory,game.result.alive],[true,false]);
  assert.equal(game.result.sorties, 2);
  assert.ok(events.slice(death).some(event => event.type === 'tracer' && event.side === 'ally'));
  console.log(`坠毁后胜利，${game.result.time.toFixed(1)} 秒，${game.result.sorties} 次出击，清除 ${game.result.removed} 处火力`);
});
