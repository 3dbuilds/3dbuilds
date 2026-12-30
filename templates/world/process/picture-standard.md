# Picture standard

When is a picture good enough? Put the game and a real photo side by side, same direction, similar light, and score seven points. **Every point needs at least 4 of 5.** There is no average: one 2 is one thing that looks false, and that is what people notice.

For an invented place, use photos of real places like it.

## The scores

| Score | Meaning |
|---|---|
| 5 | does not look out of place beside the photo |
| 4 | good enough: only a close look shows that it is a game |
| 3 | clearly a game, but nothing looks false |
| 2 | something looks false at first sight |
| 1 | plainly wrong or broken |

A point gets the score of its **worst** picture.

## The seven points

| Point | 3: not yet good enough | 4: good enough, on top of 3 | 2 or less: looks false |
|---|---|---|---|
| **1 Light** | The sun stands 15 to 40 degrees high. Everything on the ground has a dark foot. Pure white and pure black fill at most 2 % each, the sun itself aside. Indoors one can make out what the walls are made of. | The light from all sides comes from the same photographed sky one sees. On clear days, shade is bluer than the lit ground beside it (blue ÷ red at least 10 % higher). The darkest 2 % of the pixels are at 30 or below, the brightest 2 % at 150 or above; pure white and pure black at most 1 % each, also when looking towards the sun. Nothing floats. Ground seen towards the sun and away from it differs by 10 % or more. Indoor walls average 60 or more, and the view through the door is not plain white. | Things hover over the ground; large white or black areas; one cannot tell where the light comes from |
| **2 Surfaces** | Within 3 m, at least 256 texture pixels per metre. No repeating grid within 20 m. Far and near models have the same colour. Leaves have the shape of leaves. | Ground, walls and rock use scanned CC0 surfaces with normal and roughness maps, at least 512 pixels per metre within 3 m. No repeat within 50 m: three textures mixed, and patches of light and dark more than 10 m wide. Low sun draws an edge on joints and grain. Shine is uneven: wet, dry, worn. Single leaves and twigs show within 10 m. A model that switches with distance changes by 5 % in colour at most. | Blurred close up; ground like a carpet; a building that changes colour as one walks; leaves like blocks or discs |
| **3 Wear** | Ground, walls or rock, and the main sight each have at least two kinds of marks. Two kinds show in every picture. No surface stays the same for more than 10 m. | Along any 10 m of the path: three kinds, five places. Three kinds show in every picture. At the foot of walls, rocks and posts, and along the path, lies a strip of earth, leaves, moss or weeds 10 to 40 cm wide; no hard lines. Marks have a cause: water runs down below an outlet, moss grows in the shade, the middle of a path is worn. No two alike within 3 m. | Everything new from the factory; one colour from end to end |
| **4 Small things** | Along any 30 m stands at least one thing that a photo shows there. Eight each around the start and the main sight. | Within 5 m of the path, any 10 m hold six things of three kinds; never more than 5 m with both sides empty. Every picture shows ten things of five kinds, two of them made by people. Fifteen each around the start and the main sight. Something moves: a flag, leaves, water, a bird, people. | Hundreds of metres of bare land; things put there only to fill it |
| **5 Camera** | On level ground the camera is 1.5 to 2.2 m high. Looking straight ahead, the horizon lies 30 to 50 % down from the top. The player fills at most 40 % of the height. Indoors, no wall or back fills half the picture. | 1.4 to 2.0 m high, horizon 35 to 50 % down. There is a view at eye height (1.5 to 1.7 m) with nobody in the way. The camera never goes through a wall. Indoors, player and wall together cover a third at most. | Seen from a drone; mostly ground; the camera stuck to a backpack or a wall |
| **6 Depth** | Three layers can be told apart: up to 30 m, 30 to 500 m, beyond. Each is paler and closer to the sky's colour. The outline of the far land comes from real data. | Four layers, each with something one can name: within 10 m (a branch or rock reaching into the picture), to 150 m (where the path goes), to 2 km (trees, houses, rock, not blots), beyond (a ridge that matches the photo). Haze takes its colour from the sky at the horizon. Nothing appears or changes suddenly within 30 m. | Smooth blots far away; the edge of the land; steps like contour lines; a horizon that looks too near |
| **7 Sky** | Clouds have a shape, a lit side and a shaded side. Sky and ground agree: at sunset, the side with the sun and the side away from it differ. No bands. | A photographed sky, 8192 pixels wide on computers. Its sun stands where the game's sun does, at most 5 degrees off in height. Lit sides face it. A cloudless sky is fine if the photo has one, but goes from deep overhead to bright and pale at the horizon. When the hour changes, sky, light and haze change together. | Woolly lumps; one colour all over; the sky changes and the ground does not |

How to measure: pictures of 1280 × 720, colours from 0 to 255. Read pixels with a small script, not by eye. "Things" and "kinds" are counted in the picture. For heights and distances, ask the game.

The numbers come from measuring photographs and well-made browser games. They are working values: where a photo of the place clearly shows something else, the photo wins. Write that down in the review.

## Counting small things

- **Along the path**, natural things count: a bush, a stone.
- **Around the start and the main sight** (within 40 m) only count what has a name and stands alone: made things, people, animals, one well-known tree. Not grass, bushes or gravel.
- The same model side by side is one kind. At most three of one kind count. A railing is one thing.
- **Never add what the real place does not have.** This matters more than the count. If the photos show fewer than fifteen, that is the line; reach 80 % of it. Look at 30 photos, or all there are, and list what they show.
- Snow, water and open plains are empty in reality. Then the ground itself must not be empty: no square metre is plain and flat.

## Stone, snow and sand

- Look from above as well, 45 degrees or steeper. Within 10 m no triangles show: no straight fold between light and dark on a natural stone. Smooth the normals, divide the model more finely, or cover it with a normal map.
- Snow, sand and leaves lie in one piece and thin out at the edges. No separate white patches, no straight borders.
- One fold, or snow in patches, means 2 at most for point 2.

## Night

The seven points and the 4 stay. What changes:

- **Light** comes in pools, and one can tell which lamp makes which. Twice as far from the lamp, a wall has at most 60 % of the brightness. Lit surfaces are warm, unlit ones cooler. Lamps keep their shape instead of turning into white blots.
- **Against the light**, when the side one looks at lies in the shade all day, raise `photo.ambient` in the place: at 1 the bright parts may be thirty times as bright as the dark ones, at about 2.5 five times, and the eye can read both. Raise it only until the shade shows its surfaces.
- **Dark is not black.** Pure black fills 5 % at most, pure white 1 %. One still sees what a wall is made of.
- **Windows**: 30 to 70 % are lit, not all alike. Close up, something is behind them.
- **The player** gets brighter and warmer beside a lamp and darker further away.
- **The sky** is deep blue rather than black, brighter near the roofs. Over a lit town there are few stars.
- **Water** shows every lamp straight below it, at 50 to 90 % of its brightness.

A place with several times of day is scored once for each. The lowest result counts.

## Taking the pictures

1. **Fix 8 to 12 viewpoints** and never move them to look better. Always among them: the first thing one sees, the most ordinary stretch, the ground close up, a wall or rock close up, the first sight of the main thing, the main thing with the land behind it, the look back from the end, the light at the end. Add one indoors if there is an indoors, one from above if there is rock or snow, and the spot you like least.
2. **Find a photo for each**: same direction, similar season and hour. Note the source. Photos are for looking at; they go into the game only if their licence allows it.
3. **Take two sets** without buttons and text on the screen: computer at high quality, 1280 × 720, and phone at low quality.
4. **A real sight: first ask whether it is that one.** The main sight and the end of the way are set beside a photo from the same angle, before any point is given. Count and measure what makes it itself: storeys, columns, openings, steps; height to width; how far a roof reaches out; what stands on top and what it stands on. Write down the two or three things least like it, even if the picture is beautiful. A lovely fountain that is another fountain is not finished. No photo from that angle: say so, do not say "alike" from memory.
5. Put photo and picture side by side. Give each point a score and a reason in `game/design/review.md`.
6. Let a second pair of eyes score as well; see "Who judges" in [README.md](README.md).

## Not ready, whatever the scores

- any point below 4;
- holes, stretched pictures, people floating or inside walls, the edge of the land in view;
- the main sight has the wrong outline, size or direction;
- the first picture people see is not this place;
- the phone pictures are broken, or the main sight cannot be recognised in them;
- the pictures were not compared, or not taken from the fixed viewpoints.

Low quality may drop soft shadows, plants and sharpness. It may not become another style, and light keeps its direction.
