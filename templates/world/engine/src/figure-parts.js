// How the figures' models name their parts, and how each part is dressed: character.js reads it from here, so models made in another way need another
// list and no change there. A part is a mesh whose material is called PREFIX + part; it brings its own colour, normal and roughness pictures.
// Meshes with other names are dressed by their material's name (character.js, make).
const PREFIX = 'tripo_';
export const partOf = (material) => (material.startsWith(PREFIX) ? material.slice(PREFIX.length) : null);

export const skin = (part) => /head|hand|leg_/.test(part);
export const hair = (part) => /hair/.test(part);
export const metal = (part) => /bottle/.test(part);
export const cloth = (part) => !/camera|bottle/.test(part);                                              // soft light along the edge, where it is not skin
export const dust = (part) => (/boot|sock/.test(part) ? 0.45 : /backpack/.test(part) ? 0.2 : part === 'hero' ? 0.3 : 0);          // trail dust: footwear, a little on the pack; a figure in one piece (`hero`) gets it lightly, and only near the ground (the mask in character.js goes by height)

export const boots = (side) => [`boot_${side}`, `boot_${side}_bit`];      // side: 'l' or 'r'; their tops are handed over to the shin
export const legwear = ['shorts', 'trousers', 'pants'];                   // cloth below the hip joint goes with the thighs
