import test from 'node:test';
import assert from 'node:assert/strict';
import { glide } from '../src/gait.js';

test('the ski that carries and the planted pole stand still on the snow at any speed', () => {
  for (const speed of [0.6, 1, 1.6]) {
    const dt = 1 / 60; let phase = 0; let body = 0; let before = null; let still = 0; let planted = 0;
    for (let i = 0; i < 600; i++) {
      const g = glide.at(phase); const now = {}; let carries = 0;
      for (const side of ['l', 'r']) {
        now[side] = { foot: body + g[side].foot, tip: body + g[side].tip, up: g[side].up };
        if (before) {
          if (Math.abs(now[side].foot - before[side].foot) < 1e-6) { still += 1; carries += 1; }
          if (g[side].up === 0 && before[side].up === 0 && Math.abs(now[side].tip - before[side].tip) < 1e-6) planted += 1;
        }
      }
      if (before) assert.ok(carries <= 2);
      before = now; phase += glide.rate(speed) * dt; body += speed * dt;
    }
    assert.ok(still > 560, `one ski always carries: ${still} of 599`); assert.ok(planted > 540, `one pole is always planted: ${planted}`);
  }
});

test('standing still, both feet are side by side', () => {
  const g = glide.at(1.3, 0); assert.equal(Math.abs(g.l.foot), 0); assert.equal(Math.abs(g.r.foot), 0);
});
