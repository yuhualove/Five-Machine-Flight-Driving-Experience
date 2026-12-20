export function createAudio() {
  let context, master, engine, engineGain, noise;
  let enabled = true;

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || !enabled) return;
    if (!context) {
      context = new Audio();
      master = context.createGain();
      master.gain.value = .37;
      master.connect(context.destination);
      const compressor = context.createDynamicsCompressor();
      compressor.connect(master);
      master = compressor;
      const noiseBuffer = context.createBuffer(1, Math.round(context.sampleRate * 1.25), context.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      let rolling = 0;
      for (let index = 0; index < samples.length; index++) {
        rolling = (rolling + (Math.random() * 2 - 1) * .105) * .94;
        samples[index] = rolling * 2.8;
      }
      noise = noiseBuffer;
      engine = context.createOscillator();
      engine.type = 'triangle';
      engine.frequency.value = 53;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engine.connect(engineGain).connect(master);
      engine.start();
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function tone(from, to, duration, power, delay = 0, wave = 'sine') {
    if (!enabled || !context) return;
    const time = context.currentTime + delay;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from,time);
    osc.frequency.exponentialRampToValueAtTime(to,time + duration);
    gain.gain.setValueAtTime(Math.max(.001,power),time);
    gain.gain.exponentialRampToValueAtTime(.001,time + duration);
    osc.connect(gain).connect(master);
    osc.start(time);
    osc.stop(time + duration);
  }

  function boom(duration, power, lowpass) {
    if (!enabled || !context) return;
    const time = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass,time);
    filter.frequency.exponentialRampToValueAtTime(67,time + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(.001,time);
    gain.gain.linearRampToValueAtTime(power,time + .024);
    gain.gain.exponentialRampToValueAtTime(.001,time+duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(time, Math.random() * .09, duration);
  }

  return {
    unlock,
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      if (enabled) unlock();
      if (!enabled && context) engineGain.gain.setTargetAtTime(0,context.currentTime,.045);
      return enabled;
    },
    update(game, paused) {
      if (!context) return;
      const flight = enabled && !paused && game.mode === 'flight';
      engine.frequency.setTargetAtTime(45 + game.player.speed*.53,context.currentTime,.26);
      engineGain.gain.setTargetAtTime(flight ? .059 : 0,context.currentTime,.16);
    },
    events(events, player) {
      if (!enabled || !context) return;
      for (const event of events) {
        if (event.type === 'launch') tone(190,240,.5,.105);
        if (event.type === 'release') {
          boom(.29,.22,870);
          tone(243,82,.22,.16);
        }
        if (event.type === 'impact') {
          const distance = Math.hypot(player.x - event.x,player.z - event.z,player.y - event.y);
          const gain = Math.max(.22,1.05 - distance*.0037);
          boom(.84,gain,780);
          tone(82,31,.54,gain*.75);
          if (event.removed) tone(462,435,.22,.2,.20,'triangle');
        }
        if (event.type === 'hurt') {
          if (event.light) {
            tone(1250,590,.075,.075,0,'triangle');
            tone(630,340,.09,.05,.029,'triangle');
          } else {
            tone(143,67,.22,.18,.01,'square');
          }
        }
        if (event.type === 'death') { boom(1.03,1.09,510); tone(74,32,.67,.54); }
        if (event.type === 'resupply' || (event.type === 'result' && event.victory)) {
          tone(392,392,.31,.19,0,'triangle');
          tone(494,494,.32,.18,.11,'triangle');
          tone(587,587,.42,.19,.24,'triangle');
        }
      }
    },
  };
}
