// The chip's programs are made once: not again for the shade in corners with every new material, and not a second time for the picture in a lake.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import * as THREE from 'three/webgpu';
import { once } from '../../engine/src/once.js'; import { createLake, SMALL } from '../../engine/src/country/lake.js';
test('what is made once is given to every builder, with all it hangs on', () => {
  let made = 0; const node = once({ setup(b) { made++; b.getNodeProperties(this).under = 'its pass'; return { result: made }; } }); const builder = () => { const p = { own: 1 }; return { p, getNodeProperties: () => p }; };
  const [a, b] = [builder(), builder()]; const first = node.setup(a); assert.equal(node.setup(b), first); assert.equal(made, 1); assert.deepEqual(b.p, { own: 1, under: 'its pass' });
});
test('the shade in corners and its blur go through it', () => { const main = readFileSync(new URL('../../engine/src/main.js', import.meta.url), 'utf8'); assert.match(main, /aoPass = once\(ao\(/); assert.match(main, /once\(gaussianBlur\(/); assert.match(main, /if \(i === 0 && making\) back = warm\(scene\)/); });
test('small things are left out of the lake, trees, rock and a game\'s own things are not', () => {
  for (const n of ['grass-0', 'tufts', 'tufts-far', 'strewn', 'under', 'drive-dust', 'signs', 'walker', 'stone-3', 'undergrowth']) assert.ok(SMALL.test(n), n); for (const n of ['', 'tree-0', 'trunk-0', 'forest', 'forest-far', 'ground-0', 'far-land', 'rock-crag-0:true', 'bank', 'castle', 'stonehouse', 'grassland house']) assert.ok(!SMALL.test(n), n);
});
const world = () => { const scene = new THREE.Scene(); const grass = new THREE.Mesh(); grass.name = 'grass-0'; const gone = new THREE.Mesh(); gone.name = 'signs'; gone.visible = false; const house = new THREE.Mesh(); house.name = 'house'; scene.add(grass, gone, house); return { scene, grass, gone, house }; };
const pictures = (w, webgpu) => { const log = []; let on = null; return { log, samples: 4, backend: { isWebGPUBackend: webgpu }, coordinateSystem: THREE.WebGPUCoordinateSystem, xr: {}, getRenderTarget: () => on, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget(t) { on = t; }, initRenderTarget() {}, render() { log.push(['draw', on.samples, Boolean(on.isCubeRenderTarget), w.grass.visible, w.house.visible]); }, copyTextureToTexture(a, b, r, at) { log.push(['copy', at.z, b.mipmapsAutoUpdate]); } }; };
const water = { level: 0, at: [0, 0], size: 100 }; const noise = new THREE.DataTexture(new Uint8Array(4), 1, 1);
test('without shade in corners each side is drawn like the scene and copied, the small steps of the picture last; everything is shown again afterwards', () => {
  const w = world(); const r = pictures(w, true); const lake = createLake({ scene: w.scene, renderer: r, water, noise, low: true }); assert.equal(lake.take(), true);
  const drawn = r.log.filter(([k]) => k === 'draw'); assert.equal(drawn.length, 6); assert.ok(drawn.every(([, samples, cube, grass, house]) => samples === 4 && !cube && !grass && house)); assert.deepEqual(r.log.filter(([k]) => k === 'copy').map(([, z, m]) => [z, m]), [0, 1, 2, 3, 4, 5].map((z) => [z, z === 5]));
  assert.deepEqual([w.grass.visible, w.gone.visible, w.house.visible, lake.mesh.visible, r.getRenderTarget()], [true, false, true, true, null]);
});
test('with it, and on WebGL, the cube is drawn directly', () => { for (const [ao, webgpu] of [[true, true], [false, false]]) { const w = world(); const r = pictures(w, webgpu); createLake({ scene: w.scene, renderer: r, water, noise, low: false, ao }).take(); assert.equal(r.log.length, 6); assert.ok(r.log.every(([k, samples, cube]) => k === 'draw' && samples === 0 && cube)); } });
