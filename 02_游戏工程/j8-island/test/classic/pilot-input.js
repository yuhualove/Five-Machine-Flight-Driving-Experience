export const PILOT_TICK = 3 / 60;
export const FIRST_DROP_AT = 7.25;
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
  ['climb', 19, 21.5],
  ['fire', 24.2, 28.6],
];

export function createPilot({ sacrifice = false } = {}) {
  const ranges = sacrifice ? [...campaign, ['dive', 28.85, Infinity]] : campaign;
  return ({ mode, time }) => {
    if (mode !== 'flight') return {};
    const tick = Math.round(time / PILOT_TICK);
    return Object.fromEntries(ranges
      .filter(([, start, end]) => tick >= Math.round(start / PILOT_TICK) && tick < Math.round(end / PILOT_TICK))
      .map(([key]) => [key, true]));
  };
}
