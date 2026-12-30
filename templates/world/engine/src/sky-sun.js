// Where the sun stands in a photographed sky, [degrees from north by east, degrees above the horizon]: written beside the picture in the place, photo.skies: [{ name: 'my-sky', sun: [222.9, 17.5] }],
// or known to the engine for its own pictures (skies.json). tools/sky/make_sky.py writes the two numbers into <name>.json.
export function sunOf({ name, sun }, known) {
  const s = sun ?? known[name]; if (!s) throw new Error(`photo.skies: "${name}" has no place of the sun. Write it beside the name, sun: [degrees from north by east, degrees high]; tools/sky/make_sky.py puts both into ${name}.json. The engine knows ${Object.keys(known).join(', ')}`);
  if (!Array.isArray(s) || s.length !== 2 || !s.every(Number.isFinite) || Math.abs(s[1]) > 90) throw new Error(`photo.skies: the sun of "${name}" is ${JSON.stringify(s)}, it has to be [degrees from north by east, degrees high]`); return s;
}
