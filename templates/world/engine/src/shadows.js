// The sun's shadow asks only where a thing is. three.js draws it with the whole colour code of the thing's material all the same, to find out how see-through it is, and so makes a program for
// every material. (A colour that throws dots away with discard() makes holes this cannot see: such a material needs alphaTest or a maskNode.) Where nothing reads that (no holes in the material) the colours are left out, and things without wind of their own share one program. The shadow is the same, dot for dot.
//   plainShadows(renderer)        leans on three's own inside (renderer._getShadowNodes, r187); where that is missing everything stays as it was
export function plainShadows(renderer) {
  const usual = renderer._getShadowNodes; if (typeof usual !== 'function') return false; const plain = new WeakMap();
  renderer._getShadowNodes = function (m) {
    const nodes = usual.call(this, m); if (!nodes?.colorNode || m.alphaTest > 0 || m.alphaTestNode || m.alphaHash || m.maskNode || m.maskShadowNode || m.castShadowNode || this.shadowMap.transmitted === true) return nodes;
    let e = plain.get(nodes); if (!e) plain.set(nodes, e = { ...nodes, colorNode: null }); return e;
  };
  return true;
}
