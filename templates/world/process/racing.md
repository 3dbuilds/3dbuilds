# Racing with friends

Up to eight friends on one course, each on their own screen. For a game with one way from a start to a finish and a vehicle to ride. It needs a room service on the web; without its address nobody can meet, and the game itself plays as before.

## Turning it on

In `place.js`:

```js
race: {
  start: 24, gates: [350, 690], finish: 1340,      // metres from the beginning of the way
  vehicle: 'bike',                                 // id of one of place.vehicles
  rooms: { load: () => import('@engine/race/index.js'), server: 'https://…', game: 'my-race' },
}
```

`?room=` at the end of the address asks what one wants, `?room=new` opens a room, `?room=BCDF` goes into one. The name in `rooms.game` has to be listed in the room service too, letter for letter.

## Does your game already have gates?

Then add `posts: false`. Otherwise the race puts up its own at `gates` and at `finish` (two posts, a cloth with the number, a checkered cloth), and **there will be two sets**.

- The posts stop nobody; they only show where the gate is.
- What counts is the way in metres. If one can pass beside the posts, say so with `beside` in `race.rider`: a gate passed that way does not count.
- The sign that leads back to a missed gate comes either way.

## Does your game time a ride alone?

Then stop that clock while there is a room. `<body>` carries the class `race-room` as long as the race is on the page:

```js
if (!document.body.classList.contains('race-room')) { /* count, show the card, keep the best time */ }
```

Without it both count at once: the game's own card lies over the results, and a time from a room is kept as the best time alone. The two are measured from different moments and must not be mixed: in a room from the end of the countdown, alone from the start line. The room keeps its best time by itself, under another name.

## What else a game may say

Everything is listed at the top of `engine/src/race/index.js`: where each one stands at the start (`grid`), what the ride does that the engine cannot know (`rider`, with `run` for a game with a short cut), colours and type (`look`), the camera (`view`), its own wording (`words`).

## Languages

The panels speak the 19 languages of the engine. English is in `engine/src/race/words.js`, the others are in `engine/src/race/words/`. **No native speaker has read the 18 translations yet.** Before a language matters to you, let somebody who speaks it read its file. The random names are English in every language.

## Before it goes online

- Race twice in the same room: the second one has to begin at the start.
- Leave a gate out, go back through it, and finish.
- Switch the network off for a few seconds in the middle of a race.
- Switch the server off in the middle of a race: the page says so, and after a minute at the most one can play alone.
- Ride over the finish at full speed: one comes to a stand by oneself before the way ends.
- Try it on two real phones.
