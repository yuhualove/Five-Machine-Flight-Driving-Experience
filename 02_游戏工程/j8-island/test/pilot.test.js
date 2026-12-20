import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, start, step } from '../src/sim.js';
import { createPilot } from './pilot-input.js';

function play(input) {
  const game = createGame();
  const events = [];
  start(game);
  for (let tick = 0; tick < 60 * 185 && !game.result; tick++) {
    step(game,input(game),1/60);
    events.push(...game.events.splice(0));
  }
  return { game,events };
}

test('连续操纵飞行，在三次出击内夺取山头', () => {
  const { game,events } = play(createPilot());
  assert.deepEqual([game.result.victory,game.result.alive],[true,true]);
  assert.ok(game.result.sorties >= 2 && game.result.sorties <= 3);
  assert.equal(events.filter(event => event.type === 'resupply').length,game.result.sorties - 1);
  assert.ok(game.result.time > 20 && game.result.time < 150);
  assert.ok(game.result.removed >= 9);
  console.log(`存活胜利，${game.result.time.toFixed(1)} 秒，${game.result.sorties} 次出击，清除 ${game.result.removed} 处火力`);
});

test('飞行员坠毁后，已压制的地面防线未恢复，友军继续推进直到胜利', () => {
  const { game,events } = play(createPilot({ sacrificeAt:101,sacrificeFront:.72 }));
  const death = events.findIndex(event => event.type === 'death');
  assert.ok(death > 0);
  assert.deepEqual([game.result.victory,game.result.alive],[true,false]);
  assert.ok(game.result.time > 20);
  assert.ok(events.slice(death).some(event => event.type === 'tracer' && event.side === 'ally'));
  console.log(`坠毁后胜利，${game.result.time.toFixed(1)} 秒，${game.result.sorties} 次出击，清除 ${game.result.removed} 处火力`);
});
