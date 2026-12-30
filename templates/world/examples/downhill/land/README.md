# The land of this game

| File | What it is |
|---|---|
| `route.json` | the road as it is seen from above: points `[x, z]` in metres, x to the east, z to the south, in the direction one rides. Points 10 to 20 metres apart in bends, further apart on straights |
| `heights.mjs` | the height above the sea at any point. Here a formula; for a real place, a reader of its elevation data |
| `things.mjs` | trees, stones and grass, and the forest further off. It may also `add` a `clump`, `flowers`, a `fern`, a `log` or `roots` |
| `road.json` | made by the command below. Do not edit it |

Which height is rock, meadow or forest, and where the lake lies, is said in `change.json` (`level.stretches`, `level.water`): the ground and `things.mjs` both follow it.

After any change to the first three or to those two, from the top folder (in your own game write `game` for `examples/downhill`, and its slug for the other `downhill`):

```
node tools/long/cut_long.mjs examples/downhill/land/route.json examples/downhill/land/heights.mjs examples/downhill/public/places/downhill/v1/long --things examples/downhill/land/things.mjs --road examples/downhill/land/road.json
```

`public/places/downhill/v1/long/list.json` then says what each piece of the land weighs.

The land needs heights up to 1,300 metres beside the road. Further out, up to 5.5 kilometres, `heights.mjs` may answer `NaN`: the command then puts a plain range of hills there, so that nobody sees the end of the world, and says so. For a real place give it coarse heights for that part too, or the hills on the horizon are not the real ones.

The road is evened out by itself, and the land beside it with it. It cannot do wonders: where the mountain is steeper than 25 in 100, lead the road across the slope, not down it. Hairpins: two legs may lie 25 metres apart, one 25 metres above the other; between them stands a face of rock. On such a mountainside add `--grade 8`, the steepest the road may be in metres up per 100 along it, or its bends come out as steep as the slope.
Only one road, from one end to the other: forks are not possible yet.
