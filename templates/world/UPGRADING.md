# Upgrading

What each version changes for the player, and what your own `game/` needs for it. An upgrade never touches `game/`: where a part says "In `game/`", you or your assistant do it afterwards. A version that is not listed needs nothing.

The list begins at 0.1.0-dev.73. If your game is older, read all of it and play the game once from start to end after the upgrade.

## 0.1.3

**For the player:** on a computer whose browser offers WebGPU but has no graphics card for it, the game now starts in medium quality instead of the highest, which was too much for it: it could stand still for seconds or lose the picture. Everybody else sees what they saw before.

**In `game/`:** nothing is needed. `?tier=high` in the address still asks for the highest quality.

## 0.1.2

**For the player:** nothing changes.

**In `game/`:** nothing is needed. The README now says that any AI coding app that can change files will do, not only Claude Code and Codex.

## 0.1.1

**For the player:** nothing changes.

**In `game/`:** nothing is needed. On a Mac, the automatic checks now start a temporary copy of your own Chrome or Edge first and delete it afterwards; yours can be opened meanwhile, and the checks also work while the screen is off. A test browser of Playwright or Puppeteer is taken only where there is no other. `CHROME=/path/to/browser` still picks one. The guides now name the same Node.js version as `package.json`: 22.12 or newer.

## 0.1.0-dev.144

**For the player:** nothing one sees. The walking sample is lighter to draw in high quality: its grass is as thick as before, only the blades far off are simpler.

**In `game/`:** nothing is needed. If your place began as a copy of `examples/lookout/things.js`, you may take over `thin()` and the second level of the grass from there.

## 0.1.0-dev.143

**For the player:** nothing changes.

**In `game/`:** nothing is needed. `template/try.mjs` plays the phones in a temporary copy of your own Chrome again: test browsers of version 148 send touches to the wrong page, and four good samples seemed broken.

## 0.1.0-dev.142

**For the player:** in low quality the trunk of a tree close by is dark brown in the shade, no longer black.

**In `game/`:** nothing is needed. Only if you made a figure of your own whose materials are called `jacket`, `shirt`, `shorts`, `sock`, `boot`, `pack`, `mat` or `leather`: call them `cloth`; other names are shown with their own picture or colour. The script `tools/blender/build_npc_tripo.py` is no longer part of the template.

**New, for a game that wants it:** `furniture(ctx.mats)` from `engine/src/kit/furniture.js` puts up what stands beside a road: signs, a bench, a table, a board with a map of the game's own road, a litter bin, milestones, timbers, snow poles. All of it is made in code, with no files to load (`process/scenery.md`, "Beside the road").

On a Mac without a test browser, the checks now start a temporary copy of your own Chrome and delete it afterwards, so that yours can be opened meanwhile. The first start takes some seconds longer.

## 0.1.0-dev.141

**For the player:** nothing changes.

**In `game/`:** nothing is needed. This is the first version that is made to be public: `START.md` and `providers.json` no longer call themselves a draft, and no recommended link carries a commission.

## 0.1.0-dev.140

**For the player:** nothing changes.

**In `game/`:** nothing is needed. On a Mac, `template/try.mjs` and `template/stage.mjs` now take a test browser that Playwright or Puppeteer has already put on the computer, if there is one, and your own Chrome only without it: with a hidden Chrome open, a click on the Chrome icon could go to the one without a window. `CHROME=/path/to/browser` still comes first.

## 0.1.0-dev.139

**For the player:** nothing changes in a game that is already made.

**In `game/`:** nothing is needed. Only notes in a few tools and tests were cleared up.

## 0.1.0-dev.138

**For the player:** nothing changes in a game that is already made.

**In `game/`:** nothing is needed. A `shape.json` from before gives the same road and the same land, metre for metre.

**New, and off where a game says nothing:** a mountain road out of a few numbers in `game/land/shape.json`. `road` may say `from`, `to` and how many hairpins (`bends`, `apart`, `wide`) instead of every corner, and `pass` says how high the pass is and on which side the mountain rises, instead of a list of heights (`process/scenery.md`, "A road over a mountain").

## 0.1.0-dev.137

**For the player:** on phones and older computers (the low quality) conifers have boughs with twigs and a trunk instead of a stack of plain cones; they weigh no more. The first opening is shorter, most of all in Safari's engine and in the low quality, because the graphics programs are made once and not twice. The dark spot under the feet follows a step instead of being cut off by it.

**In `game/`:** nothing is needed; high and mid quality look the same as before, and a road with a large forest weighs a little less there. A lake no longer shows small things (grass, stones, signs, people) in its reflection; trees, rock and whatever the game puts up itself are still there. A game that draws `mats.needles` on a shape of its own in the low quality has to give that shape a `uv`: `plainUv(geometry)` from `engine/src/country/boughs.js` does it.

**New, and off where a game says nothing:** `light.shade` in `change.json`, how much light the sky gives where the sun does not reach. `template/pictures.mjs` now names the value to move first, and which way, when a picture is too dark, too bright or too flat (`process/scenery.md`). `gravel(ctx.mats)` from `engine/src/kit/gravel.js` is photographed broken stone for a lay-by.

## 0.1.0-dev.136

**For the player:** who loads the page again finds the car or bicycle where it was left, and sits in it if that was so. When the road of a game has been changed since, one begins at the start instead of somewhere in a hillside. Looking at fixed views (`?shot=`, or a page that sets a view) no longer counts as arriving at the end.

**In `game/`:** nothing is needed; without the new settings a game looks and weighs what it did. New in `scenery` (`process/scenery.md`): `road` (cracks, patches, worn lines, gravel along the edge), `verge` (grass, shrubs and stones beside the road), `sky` may be `cloudy` or `overcast`, `far.snow`. New elsewhere: `vehicle.colors` for small parts such as mirrors, `level.arrive`. A game with `far` gets the new mountains when its land is cut again. A vehicle of the game's own may offer `keepPlace()` → `[x, z, yaw]`, so that it is found again too (`process/riding.md`). A page that keeps the vehicle's place itself can leave that out now.

## 0.1.0-dev.135

**For the player:** on a long road, trees further off are whole trees now, not two or three loose pieces. A long paved road no longer breaks off in the grass: it begins and ends in a round place to turn, and a track is rounded off. The loading bar runs to its end before the picture lifts, and never goes back. The dark bars above and below slide in and out. Somebody who reads another language no longer sees the English title first. After the graphics were lost and the player sits on the same vehicle again, the hint how to get on does not come once more.

**In `game/`:** nothing is needed. New: `level.gates` may be 0. Then there are no gates and no task for them, and the game is won at the end of the road; right for a drive or ride one takes for the place and its view. `tasks.intro` and `intro.line` in the texts must not speak of gates then. A game that built ends of its own on a long road: `turn: false` in `longCountry({ … })` leaves the road as it was.

## 0.1.0-dev.134

**For the player:** when the browser loses the graphics card in the middle of a game, the page no longer stays empty: it loads again by itself and the player goes on from the same spot, in the car or on the bicycle if that was so. If it happens again within five minutes, a text says so, with a button to load again. In a race with friends the page comes back into the same room; a race that is under way goes on without that player.

**In `game/`:** nothing is needed. The browser keeps one more name, `lost` (`keys` in `game.json`, for a website with names of its own).

## 0.1.0-dev.133

**For the player:** in a game with `scenery`, driving up and down a long road no longer takes a little more graphics memory every time.

**In `game/`:** nothing is needed.

## 0.1.0-dev.132

**For the player:** in a game with `scenery`, bands and walls of rock are one piece of broken rock with cracks and ledges now, not a row of large stones. A game without `scenery` stays as it is.

**In `game/`:** nothing is needed. New in `scenery`, each left out for none: `banks` (a slope cut away for the road), `wear` (an old road), `far` (mountains on the horizon), `clouds` (their shadows on the land). After `banks` and `far` the land has to be cut again (`process/scenery.md`).

## 0.1.0-dev.129

**For the player:** nothing changes until you use it: rock, broken stone, tall grass, a sea, a clear sky that agrees with the sun and ground in photographs on a long road.

**In `game/`:** nothing for a game that should stay as it is. To use it: `scenery` in `game/change.json`, for example `"scenery": { "land": "alpine", "sky": "clear", "sunFrom": 200 }` (`process/scenery.md`). It needs `longRules` in `game/rules.js` and `longCountry` in `game/place.js`, as every long road has them. New checks for every game: `node template/pictures.mjs` and `node template/weigh.mjs`.

## 0.1.0-dev.128

**For the player:** nothing.

**In `game/`:** only for a long road with `photo: true` and a `materials()` of its own in `place.js`: it must pass `photos: extra?.photos` to `createMaterials` (`process/riding.md`, "Ground from photographs"). Now the console says so when it is forgotten.

## 0.1.0-dev.127

**For the player:** the first opening in Safari on a computer is some 1 to 1.5 seconds shorter (samples, 25 megabits a second: 6.5 to 7.3 seconds instead of 7.7 to 8.8). Phones and tablets as before. And in Safari ordinary calculations of a game no longer run several times slower than they need to.

**In `game/`:** only if you wrote shaders of your own: `matrix[ 1 ]` on a shader node no longer works, write `matrix.element( 1 )`. The reason stands in `template/plain-arrays.mjs`.

## 0.1.0-dev.126

**For the player:** nothing in a game that is already made.

**In `game/`:** nothing is needed. New for a long road: hairpins. Two legs of a road may lie 25 metres apart, one 25 metres above the other; before, they had to stay some 75 metres apart. Cut the land with `--grade 8` (`examples/downhill/land/README.md`). A road without hairpins gives the same files as before when it is cut again. A long road can also have photographed ground: `photo: true` in `longCountry({ … })` (`process/riding.md`, "Ground from photographs"). Without it nothing looks different. If your game has the lake of the `downhill` sample: in two places one could look under its edge. Take the last lines of `examples/downhill/land/heights.mjs` over and cut the land again.

## 0.1.0-dev.125

**For the player:** a car no longer stands still at the outer edge of a bend while the speed goes on being shown. On a long road a car slows down before ground that has not arrived yet, as a bicycle does.

**In `game/`:** nothing is needed. If you worked around the car standing still, take that out again. New for a long road: guard rails and marker posts, `rails` and `posts` of `longCountry`; `process/riding.md`, "A car on a long road", says how. In `road.rails` of a car an entry may have a side as its fourth number (1 right, -1 left); without it, it is a bridge with railings on both sides, as before.

## 0.1.0-dev.124

**For the player:** the first visit in Safari no longer stands still or opens on an empty picture, and it is a good deal shorter: small helpers beside the page (web workers) make the graphics programs, several at once. The bar moves on meanwhile and a line says that it takes this long only once; after a minute without any progress there is a message with a button to load again. On a sharp screen the game draws fewer dots than before and runs more smoothly; the picture is a little softer there, while photos the player keeps stay as sharp as they were. The mirror picture in a lake was black in some games and is there again. At the very end of a long road the ground is no longer wrapped in mist, and a game saved there opens again.

**In `game/`:** nothing is needed. Three things to know:
- **Putting it online:** the file `maker-….js` in `dist/assets` has to come from the same address as the page, not from another domain, and a Content-Security-Policy has to allow it (`worker-src 'self'`). Otherwise the game still opens, but the first visit in Safari takes two to three times as long, and nothing on the page says why.
- **Holes in a material:** make them with `alphaTest`, `alphaTestNode` or `maskNode`. A `discard()` inside `colorNode` is no longer seen by the shadow.
- **A picture of the surroundings that your game takes once** with a `CubeCamera` is whole now, also while the game loads. If you take it again for every picture behind the loading picture, set `scene.userData.draft = true` around it while `scene.userData.making` is true: the first visit is shorter then. `engine/src/country/lake.js` shows how.
- **To compare with before,** in the address: `?nohelpers`, `?wholeshapes`, `?wholeshadows`, and `?dpr=2` for the dots.

## 0.1.0-dev.123

**For the player:** nothing.

**In `game/`:** nothing is needed. A game made from the `cycle` sample was up to 4 % over the limit of triangles in mid quality; to bring it under, add `detail: { mid: { needle: 40, stones: 4 } }` to `country({ … })` in `game/place.js`: the rocks are made of fewer triangles in that quality only. High and low stay as they are.

## 0.1.0-dev.122

**For the player:** through the traveler's own eyes the shadow stays when the figure is made of one single part. On a ride of the game's own, and on a bicycle without closed hands, one no longer looks into the open tops of one's own trousers and sleeves: down and to the sides the look comes gently to rest. A race with friends can always be left for a ride alone, also while the server does not answer.

**In `game/`:** nothing is needed. If you did one of these yourself, take it out again: moving the hidden figure to another layer for its shadow, or holding the look back. A mesh of your ride that should throw no shadow gets `userData.shadow = false`. A game with a clock for riding alone and with race rooms: `process/racing.md` says how to keep them apart.

## 0.1.0-dev.120

**For the player:** a game on a website that keeps more in the same save, such as an album, no longer deletes it. Before, everything the engine did not know was gone after the first step, for signed-in players on the server too. A save that cannot be read is put aside under `<name>.broken.<time>` before a new one is written. The limit of 200 photos counts for each place and only for what the game itself wrote.

**In `game/`:** nothing; the upgrade brings it. If you changed `engine/src/brand.js`, `settings.js` or `save.js` yourself, the upgrade reports them: move your server and names into `game.json` as below and take the new files. `save.js` is now three files: `save-data.js` (what is in it, and the rules when two copies differ), `save-store.js`, `save.js`.

New in `game.json`, if you want them:
- `"api": "/api"`: a server of your own on the same address, for signed-in players. It has to store the save whole, with fields it does not know. The engine also sends counts and errors there.
- `"keys": { "save": "mysite.save" }`: other names for what the browser keeps; `engine/src/settings.js` lists them. Never change one in a game that people already play.

## 0.1.0-dev.102

**For the player:** the picture no longer stands still for a moment when a kind of tree, stone or house first comes into view. The shaded side of the stand-in trees is a little less dark.

**In `game/`:** nothing. `engine/src/race/` is new and not finished: leave it alone.

## 0.1.0-dev.91

**For the player:** nothing changes.

**In `game/`:** nothing. New, for a real place on a small map: with `horizon: true` on the land, the ground beyond its square is what `land.wild(x, z)` says, and no hills are made up on top. `wild` then has to give a height everywhere out to the horizon.

## 0.1.0-dev.90

**For the player:** on a phone held sideways the menu can be scrolled to its last line; before, Restart and what stands below it could not be reached.

**In `game/`:** nothing. New: `credits` in `game.json`, names that a licence wants to see where the player can find them, shown under the menu. `node template/check.mjs` mentions it if `ASSETS.md` lists something under CC BY or ODbL and there are none. `process/lessons.md` collects what the first real game taught.

## 0.1.0-dev.89

**For the player:** nothing changes.

**In `game/`:** nothing. New, if you want them:
- `camera: { up: 1.5, tilt: 0.2 }` in any place: the camera behind the player stands higher and looks up again. In a walking game made from the `lookout` sample add `camera: own.camera` to `place.js` and the line `camera:` from `examples/lookout/rules.js` to `rules.js`; then it can be set in `change.json`. Games that use `countryRules` or `longRules` have it already.
- `asphalt` and `cobble` in `surfaces` and `surfaceAt`: steps and wheels on a smooth road and on paving stones, made from the recordings that are there.
- Pictures in `game/design/` that are not listed in `ASSETS.md` no longer stop the check or an upgrade; they are only mentioned.

## 0.1.0-dev.88

**For the player:** nothing changes.

**In `game/`:** nothing. A sky of your own made with `tools/sky/make_sky.py` no longer needs an entry in the engine's `skies.json`, which an upgrade would take away: write where the sun stands beside its name, `skies: [{ name: 'my-sky', sun: [222.9, 17.5] }]`. The tool puts the two numbers into `my-sky.json`.

## 0.1.0-dev.87

**For the player:** far down a mountain the shadows no longer end in a straight line or go missing. Through a rider's eyes one looks ahead on a steep way down, not at the ground before the wheel.

**In `game/`:** nothing. New, if you want them:
- `far: 32000` in `country({ … })`, `longCountry({ … })` or the place itself: metres one can see. It was always 12000, and mountains behind that were cut off without a word. If `game/` sets `player.camera.far` itself, this takes its place. Things that lie almost on each other far away may flicker with a large number: look at it.
- `camera: { "up": 1.5, "tilt": 0.2 }` in `change.json`: the camera behind the player stands higher and looks up again, for steep ways down. `"evening": false` in its `light`: no sunset at the end. Both only in games whose `rules.js` uses `countryRules` or `longRules`.
- `view: { down, slope }` of a bicycle, `eye: { slope }` of a ride of your own: where the rider's eyes look.

## 0.1.0-dev.86

**For the player:** a bicycle, a car or a ride of the game's own is a little darker on the ground right under each wheel, so it no longer seems to float. The round patch between the wheels of a bicycle is gone.

**In `game/`:** nothing. If your game draws such shadows itself, take them out or write `under: false` in that vehicle.

## 0.1.0-dev.85

**For the player:** nothing changes in a game that is there already. The riding sample has clumps of grass, flowers, ferns, fallen trunks and roots beside the track.

**In `game/`:** nothing. New, if you want them: `plants: { clump: 38, flowers: 6, fern: 5, log: 0.15 }` in `country({ … })`, how many on 100 square metres beside the road; on a long road or piste `add('clump' | 'flowers' | 'fern' | 'log' | 'roots', x, z, size)` in `things.mjs`; anywhere else `strew` and `undergrowth` from `@engine/country/undergrowth.js`, whose first lines explain them. Look at the weight afterwards: `node template/try.mjs`.

## 0.1.0-dev.84

**For the player:** nothing changes.

**In `game/`:** nothing. New: on a piste the soft snow may be wider here and narrower there, and different on the left and on the right (`process/riding.md`, "A long piste"). A piste already cut stays as it is.

## 0.1.0-dev.83

**For the player:** nothing changes.

**In `game/`:** nothing, and no land has to be cut again. New: a long road can be a piste, up to 120 metres wide, with soft snow beside it and steep ground that is open to skis but not on foot (`process/riding.md`, "A long piste"). On any long road `step()` of a ride of your own now gets `ground.way`, and `--beside` and `--steep` say how far and how steeply one may leave the road.

## 0.1.0-dev.82

**For the player:** through the rider's eyes on a bicycle one sees one's own shoulders and jacket when looking aside or down, instead of sleeves cut off at the elbow. The eyes move to where the head is, and one looks at most 75 degrees to each side. In a car the hands close round the wheel. Leaves, grass and bark no longer turn white against the sun, so some trees and meadows look a little darker and richer. The plain car's dashboard is no longer black with the sun ahead.

**In `game/`:** look at your trees and grass once; if they are now too dark, make their colour lighter. A leaf or bark material of your own gets the same with `matt(material)` from `@engine/matt.js`. If your game draws its own hands, gloves or sleeves on the bicycle or at the wheel, add `hold: false` to that vehicle: then the fingers are not bent, the wrists lie where they did before 0.1.0-dev.79, and on the bicycle the figure's body is not drawn.

## 0.1.0-dev.81

**For the player:** nothing changes.

**In `game/`:** nothing for a game with a bicycle, a car or a skateboard. New: a game can bring its own way of moving, such as skis or a carriage (`process/riding.md`). A vehicle whose `kind` the engine does not know used to become a skateboard without a word; now the game stops at the start and says so. Correct the `kind`, or leave it out for the skateboard.

## 0.1.0-dev.80

**For the player:** nothing changes.

**In `game/`:** nothing. `level.stretches` may be left out now: from 0.1.0-dev.76 to 0.1.0-dev.79 a game that began as `downhill` with an older version did not build without it. This file is new, and `node template/upgrade.mjs` shows the parts of it that lie between your version and the new one.

## 0.1.0-dev.79

**For the player:** on a bicycle the hands close round the grips instead of lying on them. The plain bicycle has a bent bar, ribbed grips, brake levers and cables.

**In `game/`:** nothing if you use the plain bicycle (`devBike`). If you made a bicycle of your own, make its grips about 3.3 cm thick and let them lie on the straight line between `grip_l` and `grip_r`: the hands close round a bar of that size. A figure whose fingers have bones of their own is left as it was. For this the wrists lie about 4 cm higher and 2 cm further in than before: gloves or sleeves of your own no longer fit. From 0.1.0-dev.82 `hold: false` in `vehicles` puts the wrists back.

## 0.1.0-dev.78

**For the player:** a lake mirrors the hills and trees, one sees the bottom near the shore, and the shore is damp. Low land that is not in the lake can be walked and ridden on again; before, everything lower than the water was closed, however far away.

**In `game/`:** nothing if you only set `water`. If your game calls `createMaterials` itself, give it `water: { level, at, size }` too, or the bottom and the damp shore are missing. `mats.water` is gone: `createLake` in `engine/src/country/lake.js` makes the surface.

## 0.1.0-dev.76

**For the player:** nothing changes until you use it: rock, meadow, forest, snow or sand by height, on a long way.

**In `game/`:** nothing, unless you want to use it in a game that began as `downhill`. Then `game/change.json` takes `level.stretches` and `level.water`. Copy both from `examples/downhill/change.json`, set the heights to your own land, and pass them on in `game/place.js` as `examples/downhill/place.js` does (`bands`, `water`, `end`). Then cut the land again (`game/land/README.md`), so that trees and ground agree.

## 0.1.0-dev.75

**For the player:** the air in open country is as hazy as `light.haze` in `game/change.json` says. Before, some of it was fixed, so far hills may look clearer or paler now.

**In `game/`:** look at the far hills once, and change `light.haze` if you liked them better before. For a long way that was cut with 0.1.0-dev.74: cut the land again, its made-up hills had walls between them.

## 0.1.0-dev.74

**For the player:** on a long way the land goes on to more than 5 kilometres beside the road instead of ending in the haze.

**In `game/`:** only for a game that began as `downhill`: cut the land again (`game/land/README.md`), or the far land stays missing. `heights.mjs` may now answer NaN for points more than 1.3 kilometres from the road; plain hills are put there.

## 0.1.0-dev.73

**For the player:** boughs seen from below are no longer black. On a long way the road ends straight, and there is more room to stop at the end.

**In `game/`:** for a game that began as `downhill`, cut the land again (`game/land/README.md`), so that the end of the road is straight.
