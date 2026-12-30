// `stance` in place.js: how a figure holds itself. Left out, a figure stands as it always did.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { poseCharacter, setupCharacter } from '../../engine/src/character.js';

// a figure of bones alone, 1.5 m tall, arms and legs a little spread, as the models are made
function figure() {
  const at = { pelvis: [0, .85, 0], spine_01: [0, .95, 0], spine_02: [0, 1.05, 0], spine_03: [0, 1.15, 0], neck_01: [0, 1.28, 0], head: [0, 1.35, 0] };
  const up = { spine_01: 'pelvis', spine_02: 'spine_01', spine_03: 'spine_02', neck_01: 'spine_03', head: 'neck_01' };
  for (const [s, x] of [['l', 1], ['r', -1]]) {
    Object.assign(at, { [`clavicle_${s}`]: [.03 * x, 1.22, 0], [`upperarm_${s}`]: [.15 * x, 1.2, 0], [`lowerarm_${s}`]: [.32 * x, 1.02, 0], [`hand_${s}`]: [.44 * x, .88, .12],
      [`thigh_${s}`]: [.09 * x, .82, 0], [`calf_${s}`]: [.12 * x, .45, 0], [`foot_${s}`]: [.15 * x, .07, 0], [`ball_${s}`]: [.16 * x, .02, .12] });
    Object.assign(up, { [`clavicle_${s}`]: 'spine_03', [`upperarm_${s}`]: `clavicle_${s}`, [`lowerarm_${s}`]: `upperarm_${s}`, [`hand_${s}`]: `lowerarm_${s}`,
      [`thigh_${s}`]: 'pelvis', [`calf_${s}`]: `thigh_${s}`, [`foot_${s}`]: `calf_${s}`, [`ball_${s}`]: `foot_${s}` });
  }
  const root = new THREE.Group(); const bones = {};
  for (const n of Object.keys(at)) { bones[n] = new THREE.Bone(); bones[n].name = n; }
  for (const [n, p] of Object.entries(at)) { const q = at[up[n]] || [0, 0, 0]; bones[n].position.set(...p.map((v, i) => v - q[i])); (bones[up[n]] || root).add(bones[n]); }
  root.updateMatrixWorld(true); return setupCharacter(root);
}
function stand(stance) {
  const rig = figure(); assert.ok(rig.ok, 'the test figure lacks a bone'); if (stance) rig.stance = stance;
  for (let i = 0; i < 120; i++) poseCharacter(rig, { stride: 0, phase: 0, t: 0, idle: 0 });
  rig.source.updateMatrixWorld(true); const p = (n) => new THREE.Vector3().setFromMatrixPosition(rig.bones[n].matrixWorld);
  return { rig, p, gap: p('hand_l').x - p('hand_r').x };
}

test('without a stance, and with the usual values, a figure stands the same', () => {
  const a = stand(); const b = stand({ arms: 0.17, elbows: 0.27, weight: 0, toes: [0.06, 0.06] });
  for (const n of Object.keys(a.rig.bones)) assert.ok(a.p(n).distanceTo(b.p(n)) < 1e-9, n);
});

test('arms: further off the body moves both hands outward', () => {
  assert.ok(stand({ arms: 0.3 }).gap > stand().gap + 0.04);
});

test('weight: the hips go over the leg that carries, and the feet stay level', () => {
  const left = stand({ weight: 2.4 }); const right = stand({ weight: -2.4 });
  assert.ok(left.p('pelvis').x > right.p('pelvis').x + 0.02);
  for (const s of [left, right]) assert.ok(Math.abs(s.p('foot_l').y - s.p('foot_r').y) < 0.03);
});
