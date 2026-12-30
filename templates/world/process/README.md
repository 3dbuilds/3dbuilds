# How a game is made

START.md says what to do next. This folder says how to do it well.

| File | Use it |
|---|---|
| This page | before step 1, for the order of work and why |
| [picture-standard.md](picture-standard.md) | from step 6: how a picture is judged |
| [lessons.md](lessons.md) | in steps 5 to 7, when something looks wrong and you do not know why: what the first real game taught |
| [picture-prompts.md](picture-prompts.md) | step 4, when the user wants concept pictures |
| [scenery.md](scenery.md) | on a long road: rock, grass, sky, ground, a land out of numbers, and the checks of pictures and weight |
| [racing.md](racing.md) | when friends should race each other in the game |
| [samples/](samples/) | whenever a page in `game/design/` has to be filled in |

## The order, and why

Every step is cheap compared with the one after it. Moving a path in a plan takes a minute, in the grey model an hour, in the finished game days. So each question is settled at the earliest step where it can be seen.

| Step | Settles | Page in `game/design/` |
|---|---|---|
| 1 Idea | which place, which sight, what one does | `idea.md` |
| 2 Facts | what is true, what may be used | `facts.md` |
| 3 Route | what one sees when | `route.md` |
| 4 Look | light, colours, materials | `look.md` |
| 5 Grey model | sizes, sight lines, walking time | `build.md` |
| 6 One finished piece | how good it gets, and what that costs | `review.md` |
| 7 The rest | nothing new: the same way of working, all along the route | `review.md`, one part per stretch |

## 1 and 2. Idea and facts

- Write in one sentence what sets this place apart from any other. Pictures, sounds and tasks follow from it. "A wall that runs over the hills like a ladder" helps; "a beautiful old place" does not.
- Choose a real season and hour: opening times and the height of the sun must allow it.
- Mark every number with where it comes from: **measured** (from public map or height data), **source** (published, and sources agree), **photo** (judged by eye from a photo), **set** (our own working value). A size nobody knows still gets a number, marked "set". An empty field stops the work later.
- For satellite and street pictures, look up the terms before using them, even only to look at.

## 3. Route

Real walks are too long. Squeeze them, but keep the truth that people notice:

- **Squeeze by stretch.** Dull parts a lot, good parts little. Keep the direction of every stretch, the order of the sights, and what stands left and right.
- **Heights may shrink less than lengths**, which makes slopes steeper. Work the slope out again for every stretch.
- **Squeezing breaks sight lines.** A hill that hides the main sight in reality may be too low once everything is closer. Check from the whole path, at eye height and a few metres to each side, not from one point.
- **First look, then more.** Let people see a corner of the main sight early, or nothing at all, and all of it at one turn of the path. Note the metre where that happens.
- Something to see, take a picture of, or sit on every 20 to 30 seconds. None of it is forced; only the main line of tasks is.
- A task is: find it, walk up to it, do one thing, something answers. A wrong order gets a friendly line, never a dead end.
- The end needs a reason to stop: a view, a seat, a change of light.

## 4. Look

- Two lists of colours, never mixed up: what the **finished picture** shows, and what the **surface itself** has. The second is darker and greyer. Warm evening colour comes from the light, not from orange paint.
- One hard light, the sun. Shade is cooler because the sky lights it.
- Far things are paler, closer to the sky's colour and lower in contrast. In a squeezed place, use a little more haze than in reality, so that 300 metres look like kilometres.
- Compare with photos, not with memory: share of each colour, size of a person next to the main sight.
- For a real sight, collect photos of it from the angles the player will have, now, while its shape is still cheap to change.

## 5. Grey model

Write `build.md` first: sizes, colours, counts, and the seven to ten **pictures that must work**. Then build in plain grey and look at those pictures.

Check, in this order: can one walk from start to end; how long does it take; does the main sight show where it should and nowhere earlier; is it that sight, beside a photo from the same angle, and not only one of its kind; do sizes match a person of 1.7 metres; does the sun stand where the date and the hour put it.

## 6. One finished piece

Take 60 to 100 metres that people see first or stay at longest. Finish them completely and score them with the picture standard. This tells the user how the whole game will look, and you how long the rest takes. Improving the whole route a little at a time hides both.

Note in `review.md` what this piece cannot show, for example the far view, and check that at another spot before going on.

## 7. The rest

- One stretch at a time, each scored before the next one starts.
- Use one set of sounds, surfaces and signs all along. New ones only for a reason.
- After each stretch: the tests, the finished game built and played (`node template/try.mjs`), a walk and a run from start to end with real keys, the fixed pictures again. A change at one end breaks things at the other more often than one expects.

## Who judges

The one who built a picture is a poor judge of it. When a score matters, open a **new session**, give it only the picture standard, the game's pictures and the photos, and do not tell it your own score. Where the two differ by two points or more, look again together. The user has the last word.

## Passing a remark on

"Make it nicer" cannot be built. Write what is wrong, where, and what counts as done:

> Picture 3, foot of the wall: the wall goes straight into clean ground. Add a strip of earth and leaves, 10 to 40 cm wide. Done when no hard line is left in picture 3.

Collect the remarks on one picture, fix them together, take the picture again from the same spot.
