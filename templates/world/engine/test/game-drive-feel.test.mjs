import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { FEEL, VIEWS, createGround, createLag, createSprings, dial, drawnOut, forgetMotion, motion, nextView, openness, setMotion, thrown, uneven } from "../src/drive-feel.js";

const DT = 1 / 60; const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
// the car of car.js, straight on: how far the body moves on its wheels over a minute
const ride = (feel, kmh, side, slope = 0) => {
  const f = { ...FEEL, ...feel }; const g = createGround(f, { half: 3.2 }); const s = createSprings(f); const v = kmh / 3.6; const most = { up: 0, pitch: 0, tilt: 0 }; let jump = 0; let was = 0;
  for (let i = 0; i < 3600; i++) {
    const at = 200 + v * i * DT; const h = [[1.2, -0.68], [1.2, 0.68], [-1.2, -0.68], [-1.2, 0.68]].map(([a, r]) => (at + a) * slope + g.height(at + a, side + r, g.loose(side + r, false)));
    s.step(DT, [(h[0] + h[1] + h[2] + h[3]) / 4, (h[0] + h[1] - h[2] - h[3]) / 4.8, (h[1] + h[3] - h[0] - h[2]) / 2.72]); const S = { up: s.now[0] - at * slope, pitch: s.now[1] - slope, tilt: s.now[2] }; for (const k of Object.keys(most)) most[k] = Math.max(most[k], Math.abs(S[k])); if (i) jump = Math.max(jump, Math.abs(S.up - was)); was = S.up;          // from the drawn road
  } return { ...most, jump };
};

test("on a straight road the body moves a little, on the shoulder more, and never by leaps", () => {
  const road = ride({}, 61, 1.8); const beside = ride({}, 61, 4.4); assert.ok(road.up > 0.003 && road.up < 0.02, `${road.up}`); assert.ok(road.tilt > 0.002 && road.tilt < 0.025, `${road.tilt}`); assert.ok(beside.up > road.up * 1.4 && beside.jump > road.jump); assert.ok(road.jump < 0.004 && beside.jump < 0.006, `${road.jump} ${beside.jump}`);
});
test("bumps: 0 and seams: 0 leave a still body", () => { const r = ride({ bumps: 0 }, 61, 1.8); assert.ok(r.up < 1e-9 && r.tilt < 1e-9); });
test("uphill at a steady speed the body does not hang behind its wheels, from the first moment on", () => { const r = ride({ bumps: 0 }, 61, 1.8, 0.1); assert.ok(r.up < 0.001, `${r.up}`); });
test("a frame without time changes nothing", () => { const s = createSprings(FEEL); s.step(DT, [0, 0, 0]); s.step(DT, [0, 0, 0]); s.step(DT, [0.01, 0, 0]); const up = s.S.up; s.step(0, [0.01, 0, 0]); assert.equal(s.S.up, up); assert.ok(up < 0); });
test("the springs have an end, also after a drop or a long frame", () => { const s = createSprings(FEEL); s.step(DT, [0, 0, 0]); for (const [dt, y] of [[0.05, 1], [0.016, -2], [0.05, 0]]) { s.step(dt, [y, y, y]); assert.ok(Math.abs(s.S.up) <= 0.0351 && Math.abs(s.S.pitch) <= 0.0181 && Math.abs(s.S.tilt) <= 0.0221); } });
test("the ground is the same each time one passes, gravel begins beside the paving, and a seam is where it is said to be", () => {
  assert.equal(uneven(3.3, 7.1), uneven(3.3, 7.1)); const g = createGround({ ...FEEL, bumps: 1, seams: [50] }, { half: 3.2 }); assert.equal(g.loose(1.8, false), 0); assert.equal(g.loose(-4.5, false), 1); assert.equal(g.loose(2, true), 0); assert.equal(g.loose(6, true), 1);
  const flat = createGround({ ...FEEL, seams: 0 }, { half: 3.2 }); assert.ok(g.height(50, 1, 0) - flat.height(50, 1, 0) > 0.01); assert.equal(g.height(52, 1, 0), flat.height(52, 1, 0)); assert.equal(createGround(FEEL).loose(100, false), 0);
});
test("the camera falls back when it speeds up, closes in when it brakes, and is where it was at a steady speed", () => {
  const l = createLag(FEEL); let v = 0; let back = 0; for (let i = 0; i < 180; i++) back = l.step(DT, v += 3.1 * DT); assert.ok(back > 0.25 && back < 0.9, `${back}`); for (let i = 0; i < 600; i++) back = l.step(DT, v); assert.ok(Math.abs(back) < 0.01); for (let i = 0; i < 80; i++) back = l.step(DT, v -= 6.5 * DT); assert.ok(back < -0.4 && back >= -1.1, `${back}`);
});
test("nothing is drawn out at walking pace, more the faster it goes; the picture opens with the speed", () => { assert.equal(drawnOut(FEEL, 4), 0); assert.ok(drawnOut(FEEL, 8) > 0 && drawnOut(FEEL, 17) > drawnOut(FEEL, 8) * 2); assert.equal(drawnOut({ ...FEEL, blur: 0 }, 17), 0); assert.equal(openness(0, 19.5), 0); assert.ok(Math.abs(openness(19.5, 19.5) - 1) < 1e-9 && openness(40, 19.5) <= 1); });
test("the player's choice is kept; without one the system's wish for less motion counts", () => {
  const box = {}; const old = [globalThis.localStorage, globalThis.matchMedia]; const put = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); let less = true;
  put("localStorage", { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }); put("matchMedia", () => ({ matches: less }));
  try { forgetMotion(); assert.equal(motion(), false); less = false; forgetMotion(); assert.equal(motion(), true); setMotion(false); forgetMotion(); assert.equal(motion(), false); less = true; setMotion(true); forgetMotion(); assert.equal(motion(), true); put("localStorage", { getItem() { throw new Error("shut"); }, setItem() { throw new Error("shut"); } }); forgetMotion(); assert.equal(motion(), false); setMotion(true); assert.equal(motion(), true); } finally { put("localStorage", old[0]); put("matchMedia", old[1]); forgetMotion(); }
});
test("the shared files know no landmark, and only a landmark with a car loads them", () => {
  assert.doesNotMatch(src("ride.js"), /from '\.\/car\.js'/); assert.doesNotMatch(src("main.js"), /^import .*(car|drive-\w+)\.js/m); assert.match(src("main.js"), /kind === 'car'/);
});
test("every language names the switch", () => { const dir = new URL("../src/i18n/", import.meta.url); const names = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "languages.json"); assert.equal(names.length, 19); const all = names.map((f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"))["settings.motion"]); assert.ok(all.every(Boolean)); assert.equal(new Set(all).size, 19); });

test("nothing flies on the paving or at a crawl; beside it dust and stones, and leaves only where some lie", () => {
  const f = { ...FEEL, leaves: [[100, 200]] }; assert.deepEqual(thrown(f, 0, 17, 150, true), [0, 0, 0]); assert.deepEqual(thrown(f, 1, 1, 150, true), [0, 0, 0]);
  const slow = thrown(f, 1, 5, 150, true); const fast = thrown(f, 1, 16, 150, true); assert.ok(slow[0] > 0 && fast[0] > slow[0] && fast[1] > slow[1] && fast[2] > 0); assert.equal(thrown(f, 1, 16, 250, true)[2], 0); assert.ok(thrown({ ...FEEL, leaves: true }, 1, 16, 9, true)[2] > 0);
  assert.equal(thrown(FEEL, 1, 16, 150, true)[2], 0); assert.deepEqual(thrown({ ...FEEL, dust: 0 }, 1, 16, 0, true), [0, 0, 0]); assert.ok(thrown(f, 1, 16, 150, false)[0] < fast[0]); assert.deepEqual(thrown(f, 1, -16, 150, true), fast);
  const road = createGround(FEEL, { half: 3.2 }); assert.equal(road.loose(1.8 + 0.68, false), 0); assert.equal(createGround({ ...FEEL, paved: 0 }).loose(0, false), 1);
});
test("the number on the screen: miles or kilometres, the same written unit in every language, kilometres if nothing is said", () => {
  assert.deepEqual(dial(19.5, "mph"), [44, "mph"]); assert.deepEqual(dial(19.5, "km/h"), [70, "km/h"]); assert.deepEqual(dial(10), [36, "km/h"]); assert.deepEqual(dial(-2.8, "km/h"), [10, "km/h"]); assert.deepEqual(dial(0, "mph"), [0, "mph"]);
});
test("V goes from behind to inside to the bonnet and round again, by the key and by the button", () => {
  let v = "behind"; const seen = VIEWS.map(() => (v = nextView(v))); assert.deepEqual(seen, ["inside", "bonnet", "behind"]); assert.match(src("player.js"), /KeyV'\) this\.nextView\(\)/); assert.match(src("game.js"), /player\.nextView\(\)/);
});
test("what is far off is not drawn out", () => { assert.ok(FEEL.clear[0] < FEEL.clear[1] && FEEL.clear[1] <= 80); assert.match(src("main.js"), /rush\(lit, scenePass\.getViewZNode\(\)/); });
test("every language says what V does in a car", () => { const dir = new URL("../src/i18n/", import.meta.url); for (const f of readdirSync(dir).filter((n) => n.endsWith(".json") && n !== "languages.json")) { const d = JSON.parse(readFileSync(new URL(f, dir), "utf8")); for (const k of ["hud.view.car", "keys.view.car"]) assert.ok(d[k], `${f} ${k}`); assert.match(d["ride.car.hint"], /V/, f); assert.match(d["hud.view.car"], /V/, f); } });
