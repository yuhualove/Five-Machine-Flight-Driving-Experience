import { createGame, start, step } from './sim.js';
import { createWorld, loadPlane } from './world.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';

const keyNames = {
  KeyW: 'forward', KeyS: 'backward', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'climb', ArrowDown: 'dive', Space: 'fire',
};
const controls = Object.entries(keyNames);
const frameStep = 1 / 60;

async function main() {
  const plane = await loadPlane(__J8_ASSET__);
  const world = createWorld(document.getElementById('scene'),plane);
  const ui = createUI();
  const audio = createAudio();
  const keyboard = new Set();
  const pointers = new Map();
  const pressed = new Set();
  const input = {};
  const options = new URLSearchParams(location.search);
  const verification = options.has('verify');
  const seedText = options.get('seed');
  const fixedSeed = /^\d+$/.test(seedText ?? '') && Number(seedText) < 2 ** 32 ? Number(seedText) : undefined;
  const newGame = () => createGame(fixedSeed ?? (!__FORMATION__ || verification ? 771 : Math.floor(Math.random() * 2 ** 32)));
  let game = newGame();
  let earlier, carry = 0, animation = 0;
  let paused = false;
  let pauseReason = '';
  let watchSpeed = 2;

  function clearInput() {
    keyboard.clear();
    pointers.clear();
    pressed.clear();
  }

  function reset(launch) {
    game = newGame();
    world.reset();
    ui.reset();
    paused = false;
    pauseReason = '';
    carry = 0;
    watchSpeed = 2;
    ui.watchSpeed(2);
    clearInput();
    if (launch) {
      audio.unlock();
      start(game);
    }
    paint(0,true);
  }

  function setPause(next, reason = '') {
    if (game.mode !== 'flight' && game.mode !== 'observe') return;
    paused = next;
    pauseReason = reason;
    clearInput();
    earlier = undefined;
    paint(0);
  }

  const togglePause = () => setPause(!paused);
  const pauseOutOfFocus = () => {
    clearInput();
    if (!paused) setPause(true,'focus');
  };

  function update(dt) {
    if (paused) return;
    animation += dt;
    carry += dt * (game.mode === 'observe' ? watchSpeed : 1);
    const events = [];
    while (carry >= frameStep) {
      for (const [code,action] of controls) input[action] = keyboard.has(code) || pressed.has(action);
      for (const action of pointers.values()) input[action] = true;
      step(game,input,frameStep);
      pressed.clear();
      carry -= frameStep;
      if (game.events.length) events.push(...game.events.splice(0));
    }
    if (events.length) {
      world.effects.feed(events,game.player);
      audio.events(events,game.player);
      ui.events(events,game);
    }
    if (game.mode !== 'flight') clearInput();
  }

  function paint(dt, cut = false) {
    audio.update(game,paused);
    const aimInfo = world.render(game,paused ? 0 : dt,animation,cut);
    ui.update(game,paused,dt,aimInfo,pauseReason,world.battleView,world.markers);
  }

  function frame(time) {
    const dt = earlier === undefined ? frameStep : Math.min(.05,(time - earlier)/1000);
    earlier = time;
    if (!paused) {
      update(dt);
      paint(dt);
    }
    requestAnimationFrame(frame);
  }

  const toggleAudio = () => ui.audioState(audio.toggle());
  ui.buttons({
    start: () => reset(true),
    replay: () => reset(true),
    restart: () => reset(true),
    menu: () => reset(false),
    pause: togglePause,
    resume: togglePause,
    'watch-pause': togglePause,

    'intro-audio': toggleAudio,
    'pause-audio': toggleAudio,
    'watch-speed': () => {
      watchSpeed = watchSpeed >= 4 ? 1 : watchSpeed === 1 ? 2 : 4;
      ui.watchSpeed(watchSpeed);
    },
  });

  window.addEventListener('keydown',event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      if (!event.repeat) togglePause();
      return;
    }
    if (event.code === 'Enter' && game.mode === 'title' && !event.repeat &&
      document.activeElement.tagName !== 'BUTTON') {
      event.preventDefault();
      reset(true);
    }
    if (Object.hasOwn(keyNames,event.code) && game.mode === 'flight' && !paused) {
      event.preventDefault();
      if (!event.repeat) {
        keyboard.add(event.code);
        pressed.add(keyNames[event.code]);
      }
    } else if (event.code === 'Space' && event.repeat && paused) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup',event => keyboard.delete(event.code));
  window.addEventListener('blur',pauseOutOfFocus);
  document.addEventListener('visibilitychange',() => {
    if (document.hidden) pauseOutOfFocus();
  });
  for (const button of document.querySelectorAll('[data-key]')) {
    const action = keyNames[button.dataset.key];
    const stop = event => pointers.delete(event.pointerId);
    button.addEventListener('pointerdown',event => {
      if (game.mode !== 'flight' || paused || event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId,action);
      pressed.add(action);
    });
    button.addEventListener('pointerup',stop);
    button.addEventListener('pointercancel',stop);
    button.addEventListener('lostpointercapture',stop);
  }
  if (verification) {
    window.j8Verify = {
      read() {
        const { random, tacticsRandom, bombRandom, events, ...state } = game;
        return structuredClone(state);
      },
      advance(seconds, paintFrame = true) {
        let remaining = seconds;
        while (remaining > 1e-7) {
          const dt = Math.min(frameStep,remaining);
          update(dt);
          if (paintFrame) paint(dt);
          remaining -= dt;
        }
        if (!paintFrame) paint(0,true);
      },
    };
    paint(0,true);
  } else {
    requestAnimationFrame(frame);
  }
  window.addEventListener('resize',() => {
    if (paused || verification) paint(0,true);
  });
  document.getElementById('boot').hidden = true;
}

main().catch(error => {
  console.error(error);
  document.querySelector('#boot span').textContent = '战场加载失败，请使用支持 WebGL 2 的浏览器';
});
