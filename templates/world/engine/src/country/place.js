// A game on a road through open country, put together from its settings: what examples/drive and examples/cycle have in common.
//   country({ own: change.json, texts, id, slug, land, vehicles, road, posts, files }) → a place, as place.js exports it. Anything in it can be replaced: { ...country({…}), music: […] } files: the other languages, import.meta.glob of i18n/*.json
// Left out, the land is what the samples show. far: metres one can see, 12000 if left out; mountains behind that are not drawn. bands: other ground from a height on, [{ above: 1900, color: '#8A8578' }, { above: 2300, color: '#E8EDF2', rough: 0.6, deep: true }];
// plants: { clump: 14, flowers: 3, fern: 4, log: 0.05 }, how many on 100 square metres beside the road (undergrowth.js); treesBelow, grassBelow: metres; water: { level: metres, at: [x, z], size: radius } (lake.js); land.sight null: no needle of rock, the ending looks on along the road
// detail: { mid: { needle: 40, stones: 4 } }, for a game that is too heavy in one quality: how finely its rocks are made there; left out, needle 46 and stones 5, in low quality 24 and 3
import { Heightmap } from '../world.js';
import { createLake, underWater } from './lake.js';
import { ROAM } from './land.js';
import { createMaterials } from './look.js';
import { markOf } from '../left.js';
import { build } from './things.js';

/** The same as camera: { up, tilt } in the place, which main.js reads; kept for games that call it */
export const raised = (player, { camera }) => { if (camera) player.lift = { up: camera.up, tilt: camera.tilt }; };

export function country({ own, texts, id, slug, land, vehicles: given, road, posts, reach = 6, files = {}, bands = [], treesBelow, grassBelow, water = null, plants = null, detail, far }) {
  const vehicles = own.vehicle?.colors ? given.map((v) => ({ colors: own.vehicle.colors, ...v })) : given; const { light } = own; const end = land.at(land.end); const ahead = land.yaw(land.end); const sight = land.sight ? { p: land.sight.position, up: land.sight.height * 0.6 } : { p: [end[0] - Math.sin(ahead) * 200, end[1], end[2] - Math.cos(ahead) * 200], up: 6 }; const [sx, sy, sz] = sight.p; const toSight = Math.atan2(-(sx - end[0]), -(sz - end[2]));
  const view = (m, turn = 0, pitch = 0.12, dist = 7) => { const p = land.at(m); const yaw = land.yaw(m) + turn; return { x: p[0], z: p[2], heading: land.yaw(m), camYaw: yaw, camPitch: pitch, camDist: dist }; };
  const LIGHT = {
    exposure: light.exposure, fog: { color: '#C9D3DC', density: light.haze }, bloom: 0.05, vignette: [0.94, 0.94, 0.95], sky: { turbidity: 3, rayleigh: 1.4, mie: 0.004, mieG: 0.8 },
    sun: { color: light.sun, intensity: light.strength }, hemi: { sky: light.sky, ground: light.ground, intensity: 1.4 * (light.shade ?? 1) },
    photo: { skies: [{ name: 'table-mountain', at: 16 }], ambient: light.shade ?? 1, ground: light.ground, haze: { density: light.haze, gain: 1 }, disc: 1 },
  };
  return {
    camera: own.camera, id, slug, land: markOf(land.road), dataUrl: `places/${slug}/v1/`, text: { en: texts, files, keep: {} },
    look: { R: LIGHT, S: LIGHT, sunset: light.evening === false ? { color: light.sun } : { color: '#FFB27A', elevationDeg: 7, azimuthDeg: 256, sun: 0.8, hemi: 0.8, exposure: 1, dusk: 0.12 } }, ...(far && { far }),
    intro: { seconds: own.opening.seconds, secondsAgain: 4, dist: own.opening.distance, pitch: 0.36, turn: 0.7 },
    turnBack: { off: land.half + (land.roam ?? ROAM) - 4, hint: 'hint.turnback' },      // too far from the road: white for a moment, and back on it. Always a little before the ground is closed, or nobody would ever get there
    dust: { puff: '#A08A66', clothes: [0.62, 0.52, 0.38] }, map: { low: [128, 140, 96], mid: [176, 172, 118], high: [214, 204, 164], beyond: '#d9d2b4' },
    async prepare({ manifest, quality }) {
      manifest.models.character = manifest.models.character.replace(/\w+\.glb$/, `${own.hero}.glb`);
      Object.assign(manifest, { spawn: land.spawn, shadowFocus: land.spawn.position, route: { points: land.road } });
      if (water) { const { originX, originZ, cell, nx } = land.meta; for (let n = 0; n < land.height.length; n++) if (underWater(water, originX + (n % nx) * cell, originZ - Math.floor(n / nx) * cell, land.height[n], -0.25)) land.walk[n] = 0; }      // nobody walks into the lake; low land elsewhere stays open
      return { land, quality, heightmap: new Heightmap(land.meta, land.height, land.walk) };
    },
    textures: { paint: [], scan: [], scanLow: [], atlas: [] }, solids: {}, cards: {}, plants: { sparse: {}, halfOnLow: /^$/, castsShadow: /^$/, castsShadowUnlessLow: /^$/ },
    materials: ({ quality, extra }) => createMaterials(quality, { photos: extra?.photos, road, half: land.half, long: land.length, bands, water }),
    music: ['music-vaporware.mp3'], surfaces: ['sand'], surfaceAt: () => () => 'sand', fauna: {}, cardIcons: {}, passport: { fallbackImage: '' }, vehicles, walkers: [],
    mapStops: () => [['map.start', land.spawn.position], ['map.end', end]],
    // add ?shot=p1 … p5 to the address
    shots: { p1: view(land.start), p2: view(land.gates.length ? land.gates[0] - 16 : land.start + (land.end - land.start) * 0.2), p3: view(land.length * 0.5, -0.5), p4: view(land.end - 60), p5: view(land.end, toSight - land.yaw(land.end), 0.08) },
    createTrail(ctx) {
      const things = build(ctx, land, own.level, { posts, treesBelow, grassBelow, water, plants, detail }); const steps = things.gates; const lake = water && createLake({ scene: ctx.scene, renderer: ctx.renderer, water, noise: ctx.mats.noise, low: ctx.extra.quality.low, ao: ctx.extra.quality.ao }); let taken = !lake;
      return { props: things, ...(lake && { update() { if (!taken) taken = lake.take(ctx.player.root); } }), chain: [
        ...(steps.length ? [{ id: 'gates', steps, step: 0, position: steps[0], radius: reach, stepBanner: 'banner.gate' }] : []),
        { id: 'end', position: end, radius: reach + 1, press: !own.level.arrive, stamp: true, onDone: () => {},
          finale: { at: [sx, sy + sight.up, sz], turn: 0.14, pitch: 0.04, dist: 5.5, seconds: 12, portrait: { turn: 0.06, dist: 6, side: 0.7, fov: 64 } } },
      ] };
    },
  };
}
