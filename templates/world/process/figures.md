# Figures and vehicles of your own: what a model has to bring

Everything the engine asks of a model, in one place. A name written otherwise, or a joint left out, and the figure stays in its rest pose, without a word, or the bicycle rolls with stiff wheels and an empty saddle; for a bicycle the browser's console says which part is missing.

## A figure (the traveler, a visitor)

| What | How it has to be |
|---|---|
| File | one `.glb`, plain or Meshopt; pictures as JPEG, PNG or WebP. No Draco, no KTX2 |
| Size | metres, about 1.55 to 1.6 tall. The game draws everybody 1.15 times as large |
| Stands on | y = 0, between the feet; looks to +z, up is +y, its left hand on +x |
| Rest pose | upright, arms a little out from the body (A), hands open |
| Mesh | one skinned mesh, at most four joints to a vertex. 12,000 to 15,000 triangles for the traveler, about 5,000 for a visitor |
| Material | **the material** is called `walker`, not only the mesh; one colour picture with everything on it. Its transparency cuts out hair (below 0.42 is gone) |
| Animations | none: the engine moves the joints itself |

The joints, by these names, each a child of the one before it:

| Part | Joints |
|---|---|
| Trunk | `pelvis` → `spine_01` → `spine_02` → `spine_03` → `neck_01` → `head` |
| Arm, from `spine_03` | `clavicle_l` → `upperarm_l` → `lowerarm_l` → `hand_l`, the same with `_r` |
| Leg, from `pelvis` | `thigh_l` → `calf_l` → `foot_l`, the same with `_r` |

All twenty are needed. More joints (fingers, toes) do no harm. `_l` is the figure's own left.

Seen through its own eyes on a bicycle, the arms stay in the picture: the sleeves have to be closed up to the shoulder. `tools/blender/build_walkers.py` makes such figures with the free add-on MPFB.

## A bicycle

| What | How it has to be |
|---|---|
| Size | metres, for a rider of 1.55; it grows with the traveler. Wheels about 0.33 in radius, 1.02 from axle to axle |
| Stands on | y = 0, its middle at x = 0, z = 0 between the axles. Front to -z; if it is built to +z, set `modelTurn: Math.PI` in the vehicle |

| Named part | Its origin | Turns round | Where, on the plain one |
|---|---|---|---|
| `wheel_f` | the front axle, inside `bars` | its own x | 0, 0.33, -0.51 |
| `wheel_r` | the rear axle | its own x | 0, 0.33, 0.51 |
| `crank` | the middle of the bottom bracket | its own x | 0, 0.29, 0.10 |
| `pedal_l`, `pedal_r` | the middle of each pedal, inside `crank` | its own x | 0.14 to the side, 0.15 from the crank's middle |
| `bars` | on the head tube | its own y, which runs along the head tube | 0, 0.56, -0.37 |
| `grip_l`, `grip_r` | the middle of each grip, inside `bars` | – | 0.25 to the side, 0.90 high, z -0.205 |
| `saddle` | the middle of its top | – | 0, 0.72, 0.27 |

The hands close round the grips by themselves (`engine/src/grip.js`): the engine reads the hand from the figure's points and bends the fingers once round a bar 3.3 cm thick that runs from one grip to the other. Make the grips of your own bicycle about that thick. A figure whose fingers have bones of their own is left as it is: its fingers stay as they were made.

Does your game draw its own hands or gloves? Then write `hold: false` in that vehicle in `vehicles`: the engine leaves the fingers and wrists alone, and through the rider's eyes it does not draw the figure's body. The same goes for a car.

All nine are needed. On the bicycle `_l` lies at -x, which is the rider's left, since the bicycle looks to -z and the figure is turned to it. `engine/src/dev/bike-model.js` is a whole one, made of simple shapes, to copy the structure from.

## A helmet

`engine/src/dev/helmet.js` has one, made in code for this template (MIT, no file, nothing to list in `ASSETS.md`), and `putOn`, which fits any object to the head of any figure with the joints above:

```js
import { helmet, putOn } from '@engine/dev/helmet.js';
const trail = country({ … });
export default { ...trail, createTrail(ctx) { putOn(ctx.player.root, helmet({ color: '#C8452F' })); return trail.createTrail(ctx); } };
```

A model of your own: its middle at 0, front to +z, one unit wide. `putOn(root, thing, { up, back, size })` moves it.
