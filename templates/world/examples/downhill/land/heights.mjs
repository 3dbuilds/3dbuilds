// The height of the made-up mountain at any point: metres above the sea. x to the east, z to the south. A real place asks its elevation data here instead.
// The road comes down a broad open side of the mountain, a stream has cut into it on the west, a crag stands on the east, and at the foot is a hollow for the lake (its water: level.water in change.json).
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function mountain(x, z) {
  const down = z < -560 ? 1452 - (z + 560) * 0.42 : 1452 - (z + 560) * 0.2 * (1 - 0.08 * ease(500, 900, z));      // steep above the first bend, gentle at the foot
  const bowl = 46 * ease(705, 860, z) * (1 - ease(1500, 1900, z)) * (1 - ease(560, 900, Math.abs(x - 40))); const far = 330 * ease(2300, 3400, Math.hypot(x, z - 100)) * (1 + 0.35 * Math.sin(3 * Math.atan2(x, z - 100)) ** 2) + 420 * ease(1500, 2300, z) * ease(3400, 2300, Math.hypot(x, z - 100));
  const gully = 34 * Math.exp(-(((x + 430 + 40 * Math.sin(z / 170)) / 60) ** 2)) * ease(-900, -300, z); const crag = 170 * ease(400, 640, x) * ease(700, -100, z); const west = 210 * ease(560, 1000, -x) * ease(900, 200, z);
  const waves = 4 * Math.sin(x / 210 + 0.6) * Math.cos(z / 190) + 1.8 * Math.sin(x / 61 + z / 83) + 0.7 * Math.sin(x / 13) * Math.cos(z / 17); const rough = ease(420, 700, Math.abs(x)) * (26 * Math.abs(Math.sin(x / 74 + z / 131)) + 12 * Math.abs(Math.sin(z / 47 - x / 90)));
  const y = Math.max(down, 1190) - bowl + far - gully + crag + west + waves * (1 - 0.7 * ease(560, 700, z)) + rough; return y;
}
// all round the lake the ground comes up to its water, or one would look under its edge
export default function height(x, z) { const y = mountain(x, z); const shore = Math.hypot(x - 60, z - 1180); return y + Math.max(0, 1211 - y) * ease(790, 880, shore) * (1 - ease(1000, 1250, shore)); }
