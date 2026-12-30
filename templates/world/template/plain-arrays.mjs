// Keeps Safari quick. three.js gives every shader node the properties 0 to 31, so that one may write matrix[ 1 ]. As soon as Safari's engine meets a prototype with numbered getters,
// it stores every array of the whole page in its slowest way, for good: work on ordinary arrays then takes several times as long. Chrome does not mind.
// So the properties get names here, cell0 to cell31, and the few places where three.js uses them are changed with them. In your own shaders write matrix.element( 1 ), never matrix[ 1 ].
const NODES = '(?:worldMatrix|modelWorldMatrix|modelViewMatrix|cameraViewMatrix|modelMatrix|TBNViewMatrix|bm)';
const FILES = { 'three.tsl.js': { makes: 1, uses: 23 }, 'three.webgpu.js': { makes: 0, uses: 9 } };      // three 0.187.0
const cells = (index) => index.replace(/\[ (\d+) \]/g, '.cell$1');

export function named(file, code) {
  const { makes, uses } = FILES[file]; let made = 0; let used = 0;
  const out = code.replace(/(for \( let i = 0; i < 32; i \+\+ \) \{\s+)proto\[ i \] = \{/, (_, before) => { made += 1; return `${before}proto[ 'cell' + i ] = {`; })
    .replace(new RegExp(`(?<![\\w.$])(${NODES})((?:\\[ \\d+ \\])+)`, 'g'), (_, node, index) => { used += 1; return node + cells(index); });
  if (made !== makes || used !== uses) throw new Error(`${file}: this is another three.js than the one template/plain-arrays.mjs knows (${made} and ${used} places instead of ${makes} and ${uses}). Install three as package-lock.json says, or look the places up again.`);
  return out;
}
export const plainArrays = () => ({ name: 'game-plain-arrays', enforce: 'pre', transform(code, id) { const file = id.split('?')[0].match(/\/three\/build\/(three\.(?:tsl|webgpu)\.js)$/)?.[1]; return file ? { code: named(file, code), map: null } : null; } });
