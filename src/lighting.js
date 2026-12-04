// Daylight for the viewer. Illustrative only: the drawings give no site orientation, so the sun simply rises
// on the left of the house, passes in front of it at noon and sets on the right.
export const DAY = { min: 6.5, max: 17.5, start: 9.5 };

const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const NOON = [255, 245, 232];
const LOW = [255, 172, 108];

/** Sun direction (glTF axes, towards the sun), its colour and the light levels at `hour`. */
export function sunAt(hour) {
  const turn = ((hour - 6) / 12) * Math.PI; // 0 at 6:00, PI at 18:00
  const high = Math.sin(turn); // 0 at the horizon, 1 at noon
  const elevation = ((8 + 56 * high) * Math.PI) / 180;
  const [r, g, b] = mix(LOW, NOON, Math.min(1, high * 1.25));
  return {
    dir: [-Math.cos(elevation) * Math.cos(turn),Math.sin(elevation), Math.cos(elevation) * Math.sin(turn)],
    color: (r << 16) | (g << 8) | b,
    sun: 1.6 + 1.4 * high,
    sky: 0.3 + 0.35 * high, // sky/ground bounce
    environment: 0.25 + 0.2 * high, // soft reflections
  };
}

export const clock = (hour) => `${Math.floor(hour)}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;
