// A name for somebody who does not want to think of one: two short words, 14 letters at the most, no person's and no brand's. The room takes it like any other name.
export const FIRST = 'Quick Brave Sunny Lucky Happy Jolly Silver Golden Misty Snowy Windy Cosy Merry Clever Bold Calm Swift Mellow Dizzy Amber'.split(' ');
export const SECOND = 'Otter Badger Heron Lynx Marmot Falcon Hare Fox Owl Moose Puffin Beaver Robin Raven Seal Ibex Stoat Finch Wren Yak'.split(' ');
export const randomName = (rnd = Math.random) => { for (;;) { const n = `${FIRST[Math.floor(rnd() * FIRST.length)]} ${SECOND[Math.floor(rnd() * SECOND.length)]}`; if (n.length <= 14) return n; } };
