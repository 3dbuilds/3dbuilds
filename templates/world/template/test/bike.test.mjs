// The plain bicycle: every part the engine asks for is there, where it was, and it costs few draw calls.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { Vector3 } from 'three/webgpu'; import { devBike } from '../../engine/src/dev/bike-model.js';
test('nine named parts in their places, seven meshes, one material', () => {
  const b = devBike(); b.updateMatrixWorld(true); const at = (n) => { const o = b.getObjectByName(n); assert.ok(o, n); return o.getWorldPosition(new Vector3()).toArray(); }; const near = (n, p) => at(n).forEach((v, i) => assert.ok(Math.abs(v - p[i]) < 0.01, `${n}: ${at(n)}`));
  near('wheel_f', [0, 0.33, -0.51]); near('wheel_r', [0, 0.33, 0.51]); near('crank', [0, 0.29, 0.1]); near('pedal_l', [-0.14, 0.14, 0.1]); near('pedal_r', [0.14, 0.44, 0.1]); near('bars', [0, 0.56, -0.37]); near('grip_l', [-0.25, 0.897, -0.205]); near('grip_r', [0.25, 0.897, -0.205]); near('saddle', [0, 0.72, 0.27]);
  const m = []; b.traverse((o) => { if (o.isMesh) m.push(o); }); assert.equal(m.length, 7); assert.equal(new Set(m.map((o) => o.material)).size, 1);
});
