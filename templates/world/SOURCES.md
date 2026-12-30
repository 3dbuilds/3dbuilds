# Sources

Every file that is not our own work, and the methods we followed. The sounds in `engine/public/` come with every game; the rest under `examples/` belongs to the sample only.

| Part | Source | Licence |
|---|---|---|
| Code of the engine that comes from the game [Traveler3D](https://traveler3d.com), by the same maintainer: 111 files, namely `engine/index.html`, 83 files in `engine/src/` (`comeback.js`, which draws the picture again after the graphics card was lost, is one of them), 16 tests in `engine/test/` and 11 scripts in `tools/` | Traveler3D, given for this template | MIT, as this repository |
| 3D library, installed by npm, not in this repository | three.js, https://threejs.org | MIT |
| Contact shadows, `engine/src/softshadow.js`: our own code after a published method | Ignacio Castaño, 2013 | method only |
| Streaks and damp in `engine/public/marks/marks.webp` | ambientCG, https://ambientcg.com (sets named in `tools/marks/make_marks.py`) | CC0 |
| Fine detail of the ground in `engine/public/ground/ground.webp` and `ground-low.webp`, made by `tools/ground/make_ground.mjs`: light and dark only, no colour | Poly Haven: [withered_grass](https://polyhaven.com/a/withered_grass), [gravelly_sand](https://polyhaven.com/a/gravelly_sand), [worn_rock_natural_01](https://polyhaven.com/a/worn_rock_natural_01), [rock_face_03](https://polyhaven.com/a/rock_face_03), [rock_boulder_cracked](https://polyhaven.com/a/rock_boulder_cracked) | CC0 |
| Rock, boulders and stones of the scenery: `engine/public/kit/rocks.bin`, `rock-high.webp`, `rock-low.webp`, `rock-relief.webp`: far fewer triangles, three sizes each, colours evened out to grey, put together (`tools/materials/make_scans.py`) | Poly Haven: [Mountainside](https://polyhaven.com/a/mountainside) and [Rock Face 02](https://polyhaven.com/a/rock_face_02) by Dario Barresi, Rico Cilliers; [Coastal Cliff 02](https://polyhaven.com/a/coastal_cliff_02) by Rob Tuytel; [Namaqualand Boulder 03](https://polyhaven.com/a/namaqualand_boulder_03) and [05](https://polyhaven.com/a/namaqualand_boulder_05) by Jenelle van Heerden, Dario Barresi; [Boulder 01](https://polyhaven.com/a/boulder_01) by Rico Cilliers; [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) by Kless Gyzen | CC0 |
| Tall grass of the scenery: `engine/public/kit/tufts.webp`, four plants drawn as flat pictures (`tools/materials/make_scans.py`) | Poly Haven: [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) by Rico Cilliers | CC0 |
| Ground of the scenery: `engine/public/kit/ground-high.webp`, `ground-low.webp`, `ground-relief.webp`: put together, large light and dark evened out, colours changed (`tools/materials/make_ground.py`) | Poly Haven: [Rocks Ground 02](https://polyhaven.com/a/rocks_ground_02), [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) and [Dry Ground Rocks](https://polyhaven.com/a/dry_ground_rocks) by Rob Tuytel; [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) by Amal Kumar; [Road Damaged](https://polyhaven.com/a/road_damaged) by Dimitrios Savva | CC0 |
| Clear sky of the scenery: `engine/public/sky/clear-high.webp`, `clear-mid.webp`, `clear-low.webp`: sun disc taken out, upper half only, three sizes (`tools/sky/make_sky.py`) | Poly Haven: [Rustig Koppie (Pure Sky)](https://polyhaven.com/a/rustig_koppie_puresky) by Greg Zaal, Jarod Guest | CC0 |
| Skies for other weather, `engine/public/sky/cloudy-*.webp` and `overcast-*.webp`: the clouds are worked out by `tools/sky/make_weather.mjs`, no photograph of clouds is in them; behind them lies the clear sky above | clouds: made for this template; the blue behind: the same photograph as the clear sky, Poly Haven, [Rustig Koppie (Pure Sky)](https://polyhaven.com/a/rustig_koppie_puresky) | clouds MIT, as this repository; photograph CC0 |
| Cracks in the road and low shrubs of the scenery | drawn by `engine/src/kit/road.js` and `engine/src/kit/verge.js` while the game loads, no files | MIT, as this repository |
| Paper in `engine/public/ui/paper.webp` | made by `tools/ui/paper.py` | MIT, as this repository |
| `tools/blender/build_walkers.py` calls Blender and the add-on MPFB; neither is included | https://www.blender.org, https://extensions.blender.org/add-ons/mpfb/ | their own |

## Sounds for every game: `engine/public/audio/`

By Kenney, https://kenney.nl, all CC0. Made smaller as mono MP3.

| File | Source | Changes |
|---|---|---|
| `step-rock-0` to `-4` | [Impact Sounds](https://kenney.nl/assets/impact-sounds), footstep_concrete_000 to 004 | |
| `step-sand-0` to `-4` | Impact Sounds, footstep_snow_000 to 004 | 14 % lower and softer |
| `step-snow-0` to `-4` | Impact Sounds, footstep_snow_000 to 004 | |
| `step-wood-0` to `-4` | Impact Sounds, footstep_wood_000 to 004 | |
| `stamp` | Impact Sounds, impactWood_heavy_000 | |
| `map-open`, `map-close`, `shutter` | [RPG Audio](https://kenney.nl/assets/rpg-audio), bookOpen, bookClose, metalClick | |
| `arrive`, `click` | [Interface Sounds](https://kenney.nl/assets/interface-sounds), confirmation_002, click_002 | |

The wind is made in the browser, without a file.

## The sample: `examples/lookout/public/`

| File | Source | Author | Licence | Changes |
|---|---|---|---|---|
| `audio/music-vaporware.mp3` | "Calm Piano 1 (Vaporware)", https://opengameart.org/content/calm-piano-1-vaporware | The Cynic Project, https://pixelsphere.org | CC0 | loudness evened out, made smaller |
| `sky/table-mountain-high`, `-mid`, `-low.webp` | "Table Mountain 1", https://polyhaven.com/a/table_mountain_1 | Greg Zaal, Rico Cilliers (Poly Haven) | CC0 | sun disc taken out, brightness evened out, upper half only, three sizes (`tools/sky/make_sky.py`) |
| `people/v1/w1.glb`, `w3.glb`, `m3.glb` | skins, hair and clothes from the [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html); bodies made with MPFB | MakeHuman team | CC0 | recoloured, logos removed, fewer triangles, one texture for each person; backpacks are our own (`tools/blender/build_walkers.py`) |
| `loading/cover.jpg` | a picture taken in the sample itself | 3dbuilds | MIT, like the code | |

`examples/drive/public/`, `examples/cycle/public/` and `examples/downhill/public/` hold copies of the same music, sky and people (`w1.glb`, `m3.glb`) and a cover each, taken in the sample itself (3dbuilds, MIT). Their road, hills, trees, car and bicycle are made in code; the files in `examples/downhill/public/places/` come from its folder `land/` (`tools/long/cut_long.mjs`).

The ground, the rock, the rail and the grass are worked out in code, without files. No real person is shown.

The licences were read on the source pages on 2026-12-24.
