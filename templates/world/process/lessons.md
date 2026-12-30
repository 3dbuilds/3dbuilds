# What the first real game taught

Faults that looked like something else, and what they were. Look here when a picture or a number is wrong and you do not know why.

## Trees and plants

- **Straight upright lines in the crowns, light on one side and dark on the other.** The trees are crossed pictures, and one of two things happens. Either each picture throws its shadow on the other: then look the shadow up at the stem, once for the whole tree (`receivedShadowPositionNode`). Or two trees stand closer together than a crown is wide and their pictures cut each other: one pair can be moved or made a real tree; in a wood, where nearly every tree touches its neighbour, draw the near ones in three layers along the line of sight, so that the cut runs among the leaves.
- **Do not cure it with `depthNode`.** Depth for every dot cost 50 to 100 percent more time per frame, because hidden trees can no longer be skipped.
- **Every level has another garden.** One row of random numbers for all plants shifts as soon as one plant has fewer parts. Give each plant its own seed.

## Light

- **One level is darker than the others.** It may be the shade of a single far tree: crossed pictures throw one solid patch, real leaves let the sun through. Make the trees that stand between the sun and the sight the same on every level. Compare the levels for light, not only for shapes.
- **Everything in a shaded corner looks blue.** Only the sky lights it. Make the colours there warmer and take the gloss out before you touch the light.
- **A net of small dots on smooth faces, on the low level only.** It comes from the shadow filter. A grain in the colour hides it.
- **Roughness from noise shows squares of two by two dots.** The slope is worked out from neighbouring dots. Put only the coarse shapes into the slope and the fine ones into the colour.

## Models and figures

- **A model tears open when it is made lighter.** Its corners are doubled along the seams of the picture. Sew them together first, then reduce.
- **A figure stands well and tears when it sits.** Below the armpit parts of the jacket hang on the wrong bone. Look at every figure in every pose it will take, from both sides and close by.
- **Match a grey model against several photos, not one.** A dozen points seen in two or more photos, solved together with one known height, gave places to about 4 dots of 800. If different starts give different answers, doubt the names of the points before the numbers: one point mistaken for another spoils everything, and nothing says so.

## Weight

- **The heaviest view depends on how finely you look.** Every 10 metres the walk's highest was 923,000 triangles; every 3 metres in 16 directions it was 941,000, somewhere else.
- **What weighs most may be what nobody sees.** A pond's mirror was still drawn behind a wood: 146,000 triangles for less than a thousandth of the picture. Leave each group of things out once and count both the triangles saved and the dots that change.
- **Flat things are drawn twice** where contact shade is on: fallen leaves far away cost triangles there and shade nothing. Leave them out beyond about 45 metres.

## Measuring and testing

- **Open a fresh page for every measurement.** A helper that leaves the camera changed spoils the next one, and a saved game that was finished opens with its ending.
- **Smoothness is only worth measuring on a quiet computer that is plugged in.** On a low battery browsers draw fewer frames.
- **A grey stage behind an address flag is not covered by the game's tests.** Run them with the flag as well.
- **A comment sign in a long line swallows the code behind it**, and nothing complains. Keep comments on their own line.
