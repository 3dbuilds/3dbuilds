// Stand-ins for the pass before the picture, and shadows without colours: what they keep and what they leave alone.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three/webgpu'; import { float, vec3, vec4 } from 'three/tsl'; import { onlyShapes, shapeOf } from '../../engine/src/shapes.js'; import { plainShadows } from '../../engine/src/shadows.js';
const std = (o = {}, n = {}) => Object.assign(new THREE.MeshStandardNodeMaterial(o), n);
test('a stand-in keeps the points, the normals and the holes, and leaves the colours out', () => {
  const p = vec3(1); const n = vec3(0, 0, 1); const s = shapeOf(std({ side: THREE.DoubleSide }, { positionNode: p, normalNode: n, colorNode: vec4(1) })); assert.equal(s.positionNode, p); assert.equal(s.normalNode, n); assert.equal(s.side, THREE.DoubleSide); assert.equal(s.lights, false);
  const o = float(.5); assert.equal(shapeOf(std({}, { opacityNode: o })).opacityNode === o, false, 'solid: how see-through it is has no say'); const h = shapeOf(std({ alphaTest: .4 }, { opacityNode: o })); assert.equal(h.opacityNode, o); assert.equal(h.alphaTest, .4);
  assert.ok(shapeOf(new THREE.MeshBasicMaterial()).normalNode, 'a material without light has no relief');
});
test('a material with rules or outputs of its own is drawn itself', () => { for (const m of [std({}, { setupNormal: () => vec3(0, 0, 1) }), std({}, { setupPosition: () => {} }), std({}, { outputNode: vec4(1) }), std({}, { fragmentNode: vec4(1) }), new THREE.ShaderMaterial()]) assert.equal(shapeOf(m), null); assert.ok(shapeOf(std({}, { setupSpecular: () => {} })), 'one about the light does not matter'); });
test('the pass draws the stand-ins, follows what changes on the way, and puts everything back', () => {
  let fn = null; const got = []; const r = { getRenderObjectFunction: () => fn, setRenderObjectFunction: (f) => { fn = f; }, renderObject: (o, s, c, g, m) => got.push(m) }; const m = std(); const pass = { updateBefore() { fn({}, {}, {}, {}, m, null, null); } }; onlyShapes(pass, r);
  pass.updateBefore(); m.side = THREE.BackSide; m.polygonOffsetFactor = 3; pass.updateBefore(); assert.equal(got[0], got[1]); assert.notEqual(got[0], m); assert.equal(got[1].side, THREE.BackSide); assert.equal(got[1].polygonOffsetFactor, 3); assert.equal(fn, null);
  m.needsUpdate = true; pass.updateBefore(); assert.notEqual(got[2], got[1], 'a material made new gets a new one'); pass.updateBefore = ((u) => function () { return u.call(this); })(pass.updateBefore);
});
test('a shadow without holes needs no colours; one with holes, or coloured light, keeps them', () => {
  const colorNode = vec4(1); const positionNode = vec3(1); const cache = new Map(); const r = { shadowMap: {} }; Object.setPrototypeOf(r, { _getShadowNodes(m) { if (!cache.has(m)) cache.set(m, { version: 0, colorNode, depthNode: null, positionNode }); return cache.get(m); } }); assert.equal(plainShadows(r), true);
  const m = std(); const a = r._getShadowNodes(m); assert.equal(a.colorNode, null); assert.equal(a.positionNode, positionNode); assert.equal(r._getShadowNodes(m), a); assert.equal(cache.get(m).colorNode, colorNode, "three's own stays as it was");
  for (const k of [std({ alphaTest: .4 }), std({ alphaHash: true }), std({}, { alphaTestNode: float(1) }), std({}, { maskNode: float(1) }), std({}, { maskShadowNode: float(1) }), std({}, { castShadowNode: vec4(1) })]) assert.equal(r._getShadowNodes(k).colorNode, colorNode); r.shadowMap.transmitted = true; assert.equal(r._getShadowNodes(m).colorNode, colorNode);
  assert.equal(plainShadows({}), false);
});
