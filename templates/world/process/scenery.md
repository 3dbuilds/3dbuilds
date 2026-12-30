# Rock, grass, sky and ground on a long road

For every game made with `longCountry`: a road one drives, cycles or rolls along. All of it is written in `game/change.json`. No code, no models to look for, nothing to download: the material comes with the template.

**Say what should be there and where. Not how it is drawn.**

## The smallest one

```json
"scenery": { "land": "rocky coast", "sky": "clear", "sunFrom": 215 }
```

That is a finished setting. Rock comes out of the steep slopes, broken stone lies below it, tall grass stands in patches beside the road, the ground is made of photographs, and sun, shadows and sky agree. Look at it before you add anything. Without `scenery` a game looks and weighs what it did before.

| `land` | Take it for |
|---|---|
| `limestone ridge` | pale walls and towers over meadows |
| `dry mountain` | high, brown country, straw-coloured grass |
| `steppe` | wide and grassy, few stones |
| `desert` | warm stone, almost no grass |
| `alpine` | grey rock, green meadows |
| `rocky coast` | grey rock and turf over the sea |
| `gorge` | much rock close to the road |
| `forest` | little rock, dark green |

It chooses the stones and the colours. It does not make hills, a sea or trees: those are the land (below), `level.water`, `level.trees` and `level.forest`.

## One thing after the other

**More or less of it.** 0 to 1. Leave it out first; every land has its own amount.

```json
"rock": { "amount": 0.4 }, "grass": { "amount": 0.8 }
```

**A band of rock across a slope,** where the road needs something to look at. `at`: metres along the road from its start. `side`: as seen from the start. `off`: metres from the middle of the road. Only where the ground rises on that side; on a flat meadow it looks dropped there.

```json
"rock": { "outcrops": [{ "at": 320, "side": "left", "off": 34, "long": 46, "tall": 4 }] }
```

**A large wall or a stack in the sea,** the sight one drives towards. `line`: its course from above, in the metres of the land (x to the east, z to the south). One or two in a game are enough. Not to climb. With a `hole` one sees the sky through it.

```json
"rock": { "ridges": [{ "line": [[60, -210], [180, -250], [320, -240]], "height": 34 }] }
"rock": { "ridges": [{ "line": [[395, 150], [440, 170], [500, 176]], "height": 52, "hole": { "along": 0.5, "up": 32, "size": 8 } }] }
```

**A place to stop and look.** Stones stand left and right of the view, never in it. Put it where the road has something to show, and give `look` when that is not straight out from the road.

```json
"rock": { "views": [{ "at": 860, "side": "right", "look": [440, 170] }] }
```

**The weather.** One word changes sky, sunlight, shadows and haze together. The numbers in `light` stay as they are.

| `sky` | What one gets |
|---|---|
| `clear` | a blue morning with a few small clouds, sharp shadows |
| `cloudy` | blue with large white clouds, their shadows drift over the land (`clouds` changes how much, 0 for none) |
| `overcast` | grey all over, soft light, hardly a shadow, the distance pale |

The sun goes to the height it has in the sky’s picture and stays there, so an evening does not work with it; leave `sky` out for the low evening sun. `sunFrom`: 0 north, 90 east, 180 south. Best is a sun from the side of the road: shadows fall across it. Straight ahead it blinds, from behind everything is flat.

**A slope cut away for the road.** A bare face of earth and stone right beside the road, turf hanging over the top, broken stone at its foot. `from`, `to`: metres along the road, at least 60 apart. `high`: how far the land behind it stands over the slope as it was, 1 to 4, 2.5 if left out. `open`: gaps where the slope runs down to the road as before. Not where the road has a lay-by (both ends of a drive), and not where it turns back on itself: the cutter says so. **Cut the land again after a change**, `make_ground` or the command in `game/land/README.md`: the land behind has to rise with it.

```json
"banks": [{ "from": 180, "to": 520, "side": "left", "open": [[330, 360]] }]
```

The two ends beside a gap in `open` still look a little like a slanted board from close by: put gaps where one drives past, not where one stops or where a view stands.

**What years leave on the road.** Mended squares, cracks, tracks of wheels, damp places. 0.3 for a good road, 0.5 for an old one, 0.9 for one that nobody mends. Left out: a new road.

```json
"wear": 0.5
```

**An old road, seen from near by.** Each 0 to 1. `{}` is an old road that is looked after. What is not named follows `wear`; `shoulder` is 0.5 then.

```json
"road": { "cracks": 0.7, "patches": 0.6, "lines": 0.5, "shoulder": 0.7 }
```

| | |
|---|---|
| `cracks` | long single ones, and from about 0.4 on nets of small ones in places |
| `patches` | places mended with darker tar |
| `lines` | how far the painted lines have worn off |
| `shoulder` | the tar breaks off unevenly, gravel and earth lie over its edge. 0: a clean edge |

It costs next to nothing, only the loose gravel of `shoulder` counts as triangles. For a paved road with `ground` not switched off.

**What grows and lies beside the road.** Thick near by, thin further off, in groups with bare places between. `{}` is a good beginning.

```json
"verge": { "grass": 0.8, "shrubs": 0.4, "stones": 0.6, "reach": 60 }
```

| | If left out | From, to |
|---|---|---|
| `grass` | 0.6 | 0 to 1: tussocks, a few tall ones among them |
| `shrubs` | 0.4 | 0 to 1: low bushes |
| `stones` | 0.4 | 0 to 1: small stones |
| `reach` | 60 | 15 to 120 metres from the road to the last of them |
| `shrubColors` | those of the land | two colours, for another season: `["#8A4B2A", "#B5762F"]` is autumn |

The colour of the grass is `grass.colors`. In snow nothing of it grows. With `verge` the tall grass of the land stands thinner by itself, unless `grass.amount` says how much. If the game becomes too heavy, take `grass` down first.

**Mountains on the horizon,** up to 48 kilometres off. `high`: metres over the road. `from`: how far off they begin. `snow`: metres over the start of the road from which snow lies on them, in the gullies and on what is flat enough; steep faces stay dark. `around`: between which bearings, clockwise; left out, all round. `seed`: other mountains. Without `snow` they follow `level.stretches`: with `{ "name": "Snow", "above": 2350, "cover": "snow" }` they carry snow from there on. They need clear air: `light.haze` 0.00003 to 0.00008. **Cut the land again after a change** of anything but `snow`. A land cut before 0.1.0-dev.136 keeps its old mountains until it is cut again. On a coast leave the side of the sea free. Where `heights.mjs` knows real heights further out, those are what one sees.

```json
"far": { "high": 1500, "from": 4000, "snow": 700 }
"far": { "high": 1100, "from": 6000, "around": [285, 75] }
```

**Shadows of clouds** that drift over the land. 0.4 is a day with clouds; more than 0.6 is dull. None ever lies on the start or on a place named in `views`. A cloud that lies over a whole hillside looks like darker earth in a still picture: look at the same place a minute later before you change a colour.

```json
"clouds": 0.4
```

**Free places.** `"clear": [[120, -40, 25]]` keeps stones and tall grass 25 metres away from a house or a square. Car parks, signs, gates and the road are kept free by themselves.

**The same country, laid out another way:** `"seed": 7`. Try this before moving single stones.

**Colours.** Only when the user asks for them, or beside a photo of the real place: `rock.color` for the stone, `grass.colors` for the two colours its patches change between. The meadow keeps the colours of `level.stretches`.

After a change of `scenery` nothing has to be cut again, except after `banks` and `far`. If it was forgotten, the game shows the old ones and says so in the console. After a change of the road or the land it is always needed.

## Beside the scenery

**Small parts of the car.** `vehicle.colors` colours parts by the name the model gives them, for instance mirrors that shine white: `"vehicle": { …, "colors": { "mirror": "#59636B" } }`. There are `mirror`, `glass`, `trim`, `chrome`, `inside`, `bumper`, `rims`, `tyres` and `lamps`. A part the model does not have changes nothing, and the console names those it has. The plain stand-in car has `trim`, `chrome`, `inside`, `rims` and `tyres`, and no mirrors.

**The end.** One presses a key at the end of the road and may look round before. `"arrive": true` under `level` ends the game as soon as one gets there.

## The land out of numbers

For a made-up land, `game/land/shape.json` instead of a function:

```json
{
  "road": { "corners": [[-690, -60], [-430, 0], [-190, -120], [50, 20], [300, -90], [700, -130]], "radius": 70 },
  "points": [[-700, -60, 24], [-190, -120, 26], [50, 20, 38], [700, -130, 20], [-400, -260, 70], [400, -330, 80]],
  "hills": { "height": 26, "wide": 340 }, "rocks": { "height": 9, "wide": 85 },
  "peaks": [{ "at": [260, -620], "height": 90, "wide": 420 }],
  "coast": { "line": [[-900, 20], [-190, -50], [50, 92], [900, -50]], "land": "left", "cliff": 20, "deep": 25 },
  "calm": 32, "seed": 4
}
```

- `road.corners`: where the road turns. `radius`: 45 for a mountain road, 70 and more for a fast one.
- `points`: how high the land is at some places, on the road and on both sides of it. Between them it runs evenly. Two neighbours on the road should not differ by more than a tenth of their distance.
- `coast`: `land` says on which side the land lies as one goes along `line`. Keep the line 60 metres and more from the road. The sea itself is `"water": { "altitude": 0, "at": [50, 400], "size": 9000 }` under `level`.

### A road over a mountain

Say where the road goes and how high the pass is; the bends, the slope along the road and the mountain beside it are worked out. This is the short way to hairpins:

```json
{
  "road": { "from": [0, 0], "to": [0, 1500], "bends": 8, "apart": 44, "wide": 120, "before": 420 },
  "pass": { "top": 1400, "end": 1220, "up": "left", "rise": 170, "steep": 0.6, "fall": 70 },
  "hills": { "height": 10, "wide": 320 }, "rocks": { "height": 9, "wide": 95 }
}
```

- `road.from`, `to`: instead of `corners`. `bends`: how many hairpins, 0 to 30; with 0 the road only swings a little. `apart`: metres from one leg to the next (28 to 200, 44 if left out; the bend is a little under half of it as radius). `wide`: metres from one side of the hairpins to the other (120). `before`: metres to the first of them; left out, they lie in the middle. `first`: the side of the first bend, `"left"` or `"right"`. `sway`: 0 to 1, how much the road swings where it has no hairpins.
- `pass.top`: how high the road is at its highest place, `start` and `end` at its two ends. Leave out the end that is the pass itself. `at`: 0 to 1, where on the way the pass lies; left out, the road is as steep on both sides of it.
- `pass.up`: the side on which the mountain goes on rising, as one goes along: `"left"`, `"right"`, or `"both"` for a valley. `rise`: by how many metres; `steep`: how fast, 1 is 45 degrees. `fall`: how many metres the other side goes down.
- `points`, `hills`, `rocks`, `peaks` and `coast` work beside it as before. A point close to the road pulls it away from the heights of the pass.
- With hairpins set `level.grade` (8 to 10) in `change.json`. A road steeper than 12 in 100 is refused, and the script says how many more bends it takes; so are more bends than there is room for.

`node tools/long/shape.mjs game/land` writes `route.json` and `heights.mjs` and says what is wrong. **It replaces both files**; do not use it on a land made from real heights. Then cut the land as `game/land/README.md` says.

## Beside the road

`engine/src/kit/furniture.js` makes what people put up beside a road, in code: no files, no licence to name, and everything of one set is drawn in one call.

```js
import { furniture } from '@engine/kit/furniture.js';
const set = furniture(ctx.mats, { plain: low, seed: 1 });      // in createTrail(ctx)
set.sign(spot(6), { shows: 'parking' }).bench(spot(12)).table(spot(17)).bin(spot(22)).board(spot(26), { road: road.road, here: 0 });
ctx.scene.add(set.mesh('lay-by'));
```

| Call | Options |
|---|---|
| `bench` | `long`: metres (1.8), `back`: false for one without a back. One sits facing the way of x |
| `table` | `long` (1.9): a table with a bench on both sides |
| `board` | `road`: the points of the road, drawn on the map; `here`: 0 to 1, the spot that says "you are here". It is read from the side of x |
| `sign` | `shows`: `parking`, `left`, `right`, `bends`, `steep`; `high`: metres to its middle |
| `bin`, `milestone`, `timber`, `pole` | milestone `bands`: 1 or 2; timber `long`; pole `high` |

- The first argument is the frame of the spot, a `THREE.Matrix4`: x to the right, y up, z back towards whoever comes, zero on the ground. Legs reach 30 centimetres into it; on a slope steeper than that put them where the ground is level, such as a lay-by.
- One set for each place, not one for the whole road: what is behind one's back is then not drawn. A lay-by with all of it has about 5,000 triangles, with `plain` about 1,300.
- They stop nobody. Where one can walk, add a collider of the game's own.
- The signs show pictures, no words; there is no lettering in here.

## Look, then count

```
node template/dev.mjs --build
node template/pictures.mjs --at 300:left,820        pictures in all three qualities, in .cache/pictures/
node template/weigh.mjs                             the heaviest picture along the whole road
```

Open every picture and look at it. Then read what the scripts say:

| It says | It means |
|---|---|
| `light and dark: LOOK AT` | no real shadow or nothing bright in that view. Often right for an open meadow or a view over the sea; if all views say so, move what the line names, by one step, and look again (below) |
| `photographs of the ground: FAILED` | the photographs are loaded, but nobody sees them: a `materials()` of the game's own does not pass them on (`riding.md`) |
| `before and after` | the same views from two builds side by side. Copy `.cache/pictures` away before the change, then `--before <that folder>` |
| `weigh: FAILED` | too heavy at the place named. First `verge.grass`, `rock.amount` and `grass.amount` down, then a shorter ridge, then fewer trees |

Scores from `picture-standard.md` go in with `--scores <file>`; a 4 for light that the numbers do not hold is refused.

**Too dark, too bright, too flat.** One value at a time, all of them under `light`:

| The picture | First | Then |
|---|---|---|
| all of it too dark, nothing bright | `exposure` up by 0.05 | `strength` up by 1 |
| all of it too bright, white patches | `exposure` down by 0.05 | `strength` down by 1 |
| only the shade is black | `shade` up by 0.2 | `exposure` up by 0.05 |
| no real dark anywhere, though the sun shines | `shade` down by 0.2 | `haze` lower, `sunFrom` more to the side |
| flat and grey | `strength` up by 1 | another `sky`: `overcast` is meant to be soft |
| white and black at once | `strength` down by 1 | `shade` up by 0.2 |

`shade` is how much light the sky gives where the sun does not reach, 0.4 to 2; 1 if left out. It leaves the sun and the sky one sees alone. If one step made it worse, go back before you try the next.

**A place of gravel of your own**, such as a lay-by: `gravel(ctx.mats)` from `engine/src/kit/gravel.js` is a material of photographed broken stone for a flat shape that lies just over the land.

What goes wrong most often:

- Everything at once. Begin with `land` and `sky`, look, then add one thing where a view is empty.
- A ridge beside the road that nobody can see, or one that is higher than the hill behind it. Drive towards it.
- Rock on flat ground. Real rock comes out of slopes: change the land, not the amount.
- Grass against bare ground. `level.stretches` decides what lies there; tall grass grows only where it says meadow.

## Material of your own

`node tools/materials/choose.mjs "rocky coast"` lists what a land needs, what is there, and what to look for where something else stands in for it. All 14 pieces that come with the template are CC0 (`SOURCES.md`). A new one gets a line in `engine/src/kit/library.json` first: author, its own page, licence, which land. The same command refuses a line without them.

Stones, grass and light are files of their own in `engine/src/kit/`. `settings.js` holds what a game may say, `dress.js` puts it into the land. Rock that has grown there, walls and bands, is made in `crag.js`; loose stones are scans. A better `stones.js` can take the place of the old one as long as `stones(…)` takes the same and still gives `band`, `bank`, `group`, `ridge`, `frame`, `down`, `pieces`, `rocks` and `finish`.

Two things are there for whoever writes code, without a setting: `outcrop` in `stones.js`, a rock exactly where one wants it, and `farRoad` in `far.js`, a road one sees on a mountainside kilometres off.
