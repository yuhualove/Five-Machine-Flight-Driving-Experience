export const PILOT_TICK = 3 / 60;
export const FIRST_DROP_AT = 7;
export const PILOT_KEYS = {
  forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD',
  climb: 'ArrowUp', dive: 'ArrowDown', fire: 'Space',
};

// Each time is measured from the start click. Releasing A early lets the bank
// unwind while the nose settles onto the return leg, then onto the second pass.
const campaign = [
  ['fire', FIRST_DROP_AT, 9.4],
  ['left', 9.4, 12.7],
  ['left', 19, 21.85],
  ['climb', 19, 19.55],
  ['fire', 24.75, 29],
];

export function createPilot({ sacrifice = false } = {}) {
  const finalManeuver = sacrifice ? ['dive', 29.2, Infinity] : ['climb', 29, 30.75];
  const ranges = [...campaign, finalManeuver];
  return ({ mode, time }) => {
    if (mode !== 'flight') return {};
    const frame = Math.round(time * 60);
    return Object.fromEntries(ranges
      .filter(([, start, end]) => frame >= Math.round(start * 60) && frame < Math.round(end * 60))
      .map(([key]) => [key, true]));
  };
}
