# A way of moving of your own

The engine has a bicycle (`kind: 'bike'`), a car (`kind: 'car'`), boats and other things that follow a line (`kind: 'guided'`) and a skateboard (no `kind`). For anything else, such as skis or a carriage, the game brings its own. Everything stays in `game/`; the engine is not changed.

Look at two small ones first. Both are in `engine/src/dev/own-rides.js`, made of plain boxes:

```
node template/dev.mjs --sample cycle      then open the address with ?ride=sledge or ?ride=cart
```

The slope drives the sledge; the horse before the cart is told how fast to go. Copy the nearer one into `game/`.

## The vehicle in `game/place.js`

```js
import { ownRide } from '@engine/own-ride.js';

vehicles: [{
  id: 'ski', kind: 'ski',            // kind: the name its texts go by
  anywhere: true,                    // or stretches / areas, see engine/src/ride.js
  view: { dist: 6 },                 // how far behind the camera stands; eye: true begins through the rider's eyes
  crash: { above: 6 },               // optional: into something solid faster than this (metres a second) is a fall
  park: [x, y, z, yaw],              // optional: where it stands at the start
  keys: [[['Shift'], 'keys.ski.tuck']],      // optional: more lines for the list of keys
  create: ownRide((make) => ({ object, step, show, body })),
}]
```

Also as for the bicycle: `share: (x, z) => 0..1` for soft ground, `slow`, `keepOff`, `tracks`.

**Texts.** Six are needed in `game/i18n/en.json`, and in every other language of the game: `ride.ski` (the button), `ride.ski.title`, `ride.ski.no` (why not here), `ride.ski.hint`, `ride.ski.hint.touch`, `keys.ride.ski`; and one more for each line in `keys`. If an English one is missing, the game does not start and says which.
In a game with `game/rules.js` list them there as well: `import { rideTexts } from '#engine/country/rules.js'`, then `export const texts = { …, ...rideTexts('ski') }`. Lines of `keys` are added one by one, each with its greatest length.

## What `ownRide` does, and what you give it

It does getting on and off, slope and height of the ground, trees and edges, falling, the camera, the button and B, the stick on a phone, menus, and standing on the way again after a fall. Your function is called once with

| | |
|---|---|
| `load(file)` | loads a model, with shadows: `load('ski.glb').then((m) => object.add(m))` |
| `size` | how much bigger than 1.55 m the traveler is; `object` is made bigger by it already |
| `tier` | `'high'`, `'mid'` or `'low'`: use fewer triangles on low |
| `ground(x, z)` | height of the ground |
| `scene`, `player`, `vehicle` | when you need them |

and returns

| | |
|---|---|
| `object` | needed. A `THREE.Object3D`. Front to -z, right to +x, stands on y = 0, metres for a traveler of 1.55 m. Everything in it throws a shadow, except a mesh with `userData.shadow = false`: set it on what is only drawn through the rider's eyes, such as gloves. `castShadow = false` alone is not noticed |
| `step(S, dt, input, ground)` | needed. Changes `S`: how it moves. No drawing here, then it can be tested in Node |
| `body(S)` | needed, or `pose`. Where the body is: `{ hips, feet: { l, r }, hands: { l, r }, lean, look }`. Each point is `[x, y, z]` in the same metres as `object`, or a part of the model. Arms and legs follow. `lean` is how far the back bends forward |
| `pose(rig, { S, w, t, dt, world })` | for everything `body` cannot do; it comes after `body`. `w` goes from 0 to 1 while getting on; `world(point)` gives a point of the ride in the world |
| `show(S, dt)` | every frame, ridden or not (`S.on`): wheels, legs, skis at an angle |
| `size: { length, width }` | metres. Something wide or long is stopped at its front edge, going backwards at its rear edge, not only in the middle, and tilts with the ground |
| `touch` | where it touches the ground: `[[f, s, long, wide], …]`, metres ahead of its middle, to the right of it, and how far the dark under it reaches along and across; a fifth number turns the patch, radians to the left. If the parts move, as skis do in a snowplough, change the numbers or give a function `(S) => [[…], …]`: it is asked in every frame. The number of patches stays as it was at first. On snow, near black looks dirty: `under: { color: '#9DB8D6', strength: 0.6 }` in the vehicle; with `lift: 0.006` there it stays below something as thin as a ski. Left out, something small gets one patch and something large none; `under: false` in the vehicle leaves it out |
| `bar: true` | the hands close round a handlebar, as on the bicycle |
| `eye: { up, on, down, fov, slope, low, around }` | the view through the rider's eyes: height, forward, how far it looks down, angle. On a steep way down it looks up and ahead by itself; `slope` says how much of the slope it follows instead, 0 to 1. To keep a summit in the picture on skis try `down: 0.05, slope: 0.2`. Only arms and legs are drawn, so the look comes to rest before one sees into trousers and sleeves: `low` how far down in all, 0.96 from the start, `around` how far to either side, 1.3, both in radians |
| `camera(S, dt, force)` | a camera of your own in place of the usual one |
| `reset(S)` | the walk begins anew |

**`S`**, which `step` changes: `v` metres a second (below 0 goes backwards), `yaw` where it looks (0 is -z, it grows to the left), `lean` over to the right in radians, `drift` how far it slides to the left of where it looks, `air` metres above the ground. The engine writes `on`, `x`, `y`, `z` and `fallen` (seconds since a fall). Put your own values into it as well.

**`input`**: `x` 1 is right, `y` 1 is forward, both from keys or the stick. A phone has only the stick: whatever hangs on another key needs a way without it.

**`ground`**: `rise` metres up per metre ahead (below 0 is downhill), `side` the same to the right, `share` how fast this ground and the end of the area let it go: respect it. `busy`: getting on or off, or a menu is open; the engine then brings it to a stand by itself. `way`, on a long road or piste, otherwise `null`: `off` metres beyond the edge (below 0: on it), `side` 1 right of the middle or -1 left, `yaw` where it leads, `half` its half width here, `soft` how wide the soft snow is on this side, `run` metres from its start.

`step` may return `'fall'`.

Rules that save trouble:

- W has to move it from a stand, or `node template/try.mjs` reports that one gets on but does not move.
- Leave a way out in front of a wall: turn on the spot when slow, or go backwards.
- Ground too steep to walk is closed to vehicles as well. A long piste opens it to a ride that manages it, see below; on a small map make the run open in the game's land.

## A long piste

A slope of several kilometres is cut like the long road of the `downhill` sample (`examples/downhill/land/README.md`), with one more word:

```
node tools/long/cut_long.mjs game/land/route.json game/land/heights.mjs game/public/places/<slug>/v1/long --things game/land/things.mjs --road game/land/road.json --kind piste --half 20
```

| | |
|---|---|
| `--kind piste` | the land keeps its own shape: nothing evened out, no asphalt, no lines |
| `--half 20` | metres from the middle to the edge. Where it is wider or narrower give that point of `route.json` a third number, `[x, z, half]`; in between it changes evenly. At most 60 |
| `--beside 15` | soft snow on both sides, also open. Beyond it nobody goes. Where it is narrower give the point two more numbers, `[x, z, half, left, right]`: metres on the left and on the right as one goes down, 0 to 40; `null` in any of the three places means the option. With 0 the ground still stays open for 2 metres, so that nobody is held up on the edge itself |
| `--steep 0.45` | how steep the soft snow may be on foot. The piste itself is open whatever its slope |

`near(x, z)` in `things.mjs` counts from the middle; use `edge(x, z)`, metres beyond the edge, to keep trees off a piste.

In `game/place.js` give the road to `longCountry` as the sample does. Without `bands` all the land is snow. The ride gets two things by itself:

- `steep`, which you write into the vehicle: `steep: 1` means it manages soft snow that falls 100 in 100. Without it, only what one could walk on is open. Only a ride made with `ownRide` can do this.
- In the soft snow nobody can get off. B then says `ride.ski.stay`, so that text is needed too (`rideTexts('ski', { stay: true })` in `game/rules.js`). Nearly standing there, A and D turn on the spot and W steps forwards, uphill as well, whatever your `step` does: so there is always a way back.

How soft the snow feels is up to you: `ground.share` is lower there (0.55), and with `ground.way` your `step` can pull gently back to the piste.

The ground has a point every 2 metres. Moguls and the ribs of a groomed run are too small for it: they can be painted, not ridden over. One piste from top to bottom, no forks.

## All of it yourself

`create` may also be your own function without `ownRide`. It gets `{ scene, player, vehicle, loadModel, here }` and returns what `engine/src/bike.js` returns:

- needed: `on()` is one riding, `go()` get on, `stop()` get off, `idle(dt, blocked)` every frame;
- may be there: `end()` off at once, `put(x, z, yaw)` stand there, `settle()` seated at once, `reset()` the walk begins anew, `here()` returns `{ mount, keep, room }` in place of the vehicle's own ground, `keepPlace()` returns `[x, z, yaw]`, where it stands: then it is there again after the page is loaded anew.

While riding set `player.ride = { own: <what you returned>, drive(dt, input), … }` and take it back to `null` at the end. `here(position)` says whether one may ride there.

An unknown `kind` without `create`, or something missing in what comes back, stops the game at the start with a line that names it.

## Checking it

`node template/try.mjs` gets on, moves and takes a picture, on a computer and as a phone. A game that begins on its vehicle is moved as it is. In the browser's console on the dev server: `__t3d.game.rides.seat({ id: 'ski' })` puts the traveler on it, `__t3d.game.rides.riding()` says what is ridden, `__t3d.game.rides.end()` gets off, `__t3d.player.ride.own.S` are the values above.

## A car on a long road

`longCountry` takes a car like any other vehicle: `vehicle: { id: 'car', kind: 'car', model, drive: { speed, top } }`. It is kept on the road without being told. `road: { half, lane }` in the vehicle says how far from the middle line the middle of the car may go and where its lane is; left out, it is 0.8 metres less than the paving, and half of it. Where the ground ahead has not arrived yet, the car slows down by itself and stands before the gap.

Beside the road, for every vehicle:

```js
longCountry({ …,
  rails: [{ from: 420, to: 560, side: 'right' }],      // guard rails, in metres along the road from its start
  posts: { every: 25, side: 'both' },                  // marker posts; `posts: 25` is the same
})
```

`side` is `'left'`, `'right'` or `'both'`, as seen from the start of the road towards its end, whichever way one drives. A rail stands 0.4 metres beside the paving. A car scrapes along it and gets slower, nobody rides or walks through it. Without a rail the edge of the road is soft: the car is held there and nothing is seen or heard. Posts are only to look at, and stay away where a rail stands. To keep them off somewhere else, such as before a car park: `posts: { every: 25, side: 'both', except: [{ from: 6, to: 46, side: 'right' }] }`. Both come and go with the ground and count in the limit of triangles; a rail is about 12 triangles a metre and side with its shadow, 6 in low quality.

## Ground from photographs

In a new game set `scenery` in `change.json` instead ([scenery.md](scenery.md)): it brings colour photographs, stones, grass and a sky as well. What follows is the older, smaller way, for a game without it.

A long road draws its ground from noise unless `place.js` says `photo: true` in `longCountry({ … })`. Then grass, gravel and rock get the fine light and dark of photographs, 512 points to a metre close by and 256 on a weak device. It adds 1.2 MB to load, 0.3 MB on a weak device.

- **The colours stay yours**: those of `look.js` and of `bands`. The photographs bring only light and dark.
- **Your own `materials()` must pass them on.** If `place.js` replaces the one of `longCountry`, write `materials: ({ quality, extra }) => createMaterials(quality, { …, photos: extra?.photos })`. Without it the photographs are loaded and the ground looks as before; the browser's console says so.
- **Steep ground turns to rock by itself**, with beds, joints and cracks, seen from the side so that nothing is drawn out. Between the grass and a face lies broken stone.
- **Single stones at the foot of a face** are laid by `things.mjs`: `foot(x, z)` is 1 where they belong and 0 where they do not. `if (random() < foot(x, z)) add('stone', x, z, 0.2 + random() ** 3 * 1.2)`. Try many spots, most of the land is no foot. Keep an eye on the weight.
