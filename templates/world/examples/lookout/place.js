// The sample: a path round a small hill to a rail, and a tall needle of rock behind it. Everything is worked out in code; the only
// files are the people, the sky, the music and the loading picture. land.js: the ground. look.js: what it is made of. things.js: what stands on it.
// change.json: everything that can be changed without code, rules.js: what each of its values may be.
import en from './i18n/en.json';
import own from './change.json';
import { Heightmap } from '@engine/world.js';
import { makeLand } from './land.js';
import { createMaterials } from './look.js';
import { build } from './things.js';

const land = makeLand(own.level); const { light } = own;
const [ex, ey, ez] = land.lookout; const [sx, sy, sz] = land.stone.position;
const toStone = Math.atan2(-(sx - ex), -(sz - ez));                        // the way one looks from the end of the path
const at = (m) => land.route[Math.round(Math.min(1, m / land.length) * (land.route.length - 1))];
const along = (m) => { const [a, , b] = at(m); const [c, , d] = at(Math.min(land.length, m + 9)); return Math.atan2(-(c - a), -(d - b)); };
const view = (p, yaw, pitch = 0.1, dist = 4.8) => ({ x: p[0], z: p[2], heading: yaw, camYaw: yaw, camPitch: pitch, camDist: dist });

const LIGHT = {
  exposure: light.exposure, fog: { color: '#C9D3DC', density: 0.0006 }, bloom: 0.05, vignette: [0.94, 0.94, 0.95],
  sky: { turbidity: 3, rayleigh: 1.4, mie: 0.004, mieG: 0.8 },             // only if the photographed sky does not load
  sun: { color: light.sun, intensity: light.strength }, hemi: { sky: light.sky, ground: light.ground, intensity: 1.4 },
  photo: { skies: [{ name: 'table-mountain', at: 16 }], ambient: 1, ground: light.ground, haze: { density: light.haze, gain: 1 }, disc: 1 },
};

export default {
  id: 'sample/lookout', slug: 'lookout', dataUrl: 'places/lookout/v1/',
  text: { en, files: import.meta.glob(['./i18n/*.json', '!./i18n/en.json'], { import: 'default' }), keep: {} },
  look: { R: LIGHT, S: LIGHT, sunset: { color: '#FFB27A', elevationDeg: 7, azimuthDeg: 256, sun: 0.8, hemi: 0.8, exposure: 1, dusk: 0.12 } },
  stance: own.stance, camera: own.camera,
  intro: { seconds: own.opening.seconds, secondsAgain: 4, dist: own.opening.distance, pitch: 0.42, turn: 0.7 },
  dust: { puff: '#A08A66', clothes: [0.62, 0.52, 0.38] },
  map: { low: [150, 158, 112], mid: [196, 184, 130], high: [226, 214, 172], beyond: '#d9d2b4' },

  async prepare({ manifest, quality }) {
    manifest.models.character = manifest.models.character.replace(/\w+\.glb$/, `${own.hero}.glb`);
    Object.assign(manifest, { spawn: land.spawn, shadowFocus: land.spawn.position, route: { points: land.route } });
    return { land, quality, heightmap: new Heightmap(land.meta, land.height, land.walk) };
  },
  textures: { paint: [], scan: [], scanLow: [], atlas: [] }, solids: {}, cards: {},
  plants: { sparse: {}, halfOnLow: /^$/, castsShadow: /^$/, castsShadowUnlessLow: /^$/ },
  materials: ({ quality }) => createMaterials(quality),

  music: ['music-vaporware.mp3'],
  surfaces: ['sand'], surfaceAt: () => () => 'sand',
  fauna: {}, cardIcons: {}, passport: { fallbackImage: '' },
  walkers: own.visitors.map(({ from, ...g }) => ({ ...g, at: from, look: [-90, 0] })),
  mapStops: () => [['map.start', land.spawn.position], ['map.lookout', land.lookout]],

  // the seven pictures of design/build.md: add ?shot=p1 … p7 to the address
  shots: {
    p1: view(at(1), along(1)), p2: view(at(45), along(45)), p3: view(at(100), along(100) - 0.5), p4: view(at(150), toStone + 0.1),
    p5: view(land.lookout, toStone + 0.12, 0.06), p6: view(land.lookout, along(140) + Math.PI, 0.16), p7: view(at(45), along(45), 0.95, 3.2),
  },

  createTrail(ctx) {
    const things = build(ctx, land, toStone, own.level);
    return {
      props: things,
      chain: [{ id: 'lookout', position: land.lookout, radius: 2.4, press: true, stamp: true, onDone: () => {},
        finale: { at: [sx, sy + 20, sz], turn: 0.14, pitch: 0.04, dist: 5, seconds: 12, portrait: { turn: 0.06, dist: 6, side: 0.7, fov: 64 } } }],
    };
  },
};
