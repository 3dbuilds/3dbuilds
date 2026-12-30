// The pass before the picture that tells the shading of corners how far everything is and which way it faces. three.js draws it with the materials themselves: for nearly every one a second
// program, its colours and lights worked out and thrown away. Here each thing is drawn with a plain stand-in that keeps only what gives it its shape: where its points are, its normals, its holes.
// Things without a relief, wind or holes of their own share one program. The pass has the same content, dot for dot.
//   onlyShapes(prePass, renderer)
import { NodeMaterial } from 'three/webgpu';
import { float, materialColor, negateOnBackSide, normalViewGeometry, vec4 } from 'three/tsl';

const NODES = ['positionNode', 'normalNode', 'opacityNode', 'alphaTestNode', 'maskNode', 'depthNode', 'vertexNode', 'geometryNode'];
const SAME = ['side', 'alphaTest', 'alphaHash', 'alphaToCoverage', 'depthTest', 'depthWrite', 'depthFunc', 'colorWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'wireframe', 'flatShading', 'opacity',
  'normalMap', 'normalMapType', 'normalScale', 'bumpMap', 'bumpScale', 'displacementMap', 'displacementScale', 'displacementBias'];
// numbers and switches a game may change on the way: looked up for every picture
const LIVE = ['side', 'alphaTest', 'opacity', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'bumpScale', 'displacementScale', 'displacementBias', 'normalScale', 'depthTest', 'depthWrite', 'colorWrite'];
// a material with a rule of its own for one of these is drawn itself: the stand-in would not know it
const OWN = ['setup', 'setupNormal', 'setupPosition', 'setupPositionView', 'setupVertex', 'setupModelViewProjection', 'setupDepth', 'setupDiffuseColor', 'setupOutput', 'setupClipping', 'setupVariants'];
const HOLES = ['map', 'alphaMap', 'color'];

/** The stand-in of a material; null: it has to be drawn itself (its own picture code, its own outputs) */
export function shapeOf(m) {
  if (OWN.some((k) => Object.hasOwn(m, k)) || m.fragmentNode || m.outputNode || m.mrtNode || m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial || m.isLineBasicMaterial || m.isSpriteMaterial || m.isPointsNodeMaterial || m.isLineBasicNodeMaterial || m.isSpriteNodeMaterial) return null;
  const s = new NodeMaterial(); s.name = 'shape'; s.lights = false; s.fog = false;
  for (const k of SAME) if (m[k] !== undefined) s[k] = m[k];
  for (const k of NODES) if (m[k]) s[k] = m[k];
  if (m.isMeshBasicMaterial || m.isMeshBasicNodeMaterial) s.normalNode = negateOnBackSide(normalViewGeometry);      // as three does it: such a material has no relief
  const holes = m.alphaTest > 0 || m.alphaTestNode || m.alphaHash;
  if (holes) { for (const k of HOLES) if (m[k] !== undefined) s[k] = m[k]; s.vertexColors = m.vertexColors; s.colorNode = vec4(0, 0, 0, m.colorNode ? vec4(m.colorNode).a : materialColor.a); }
  else { s.opacityNode = float(1); s.colorNode = vec4(0, 0, 0, 1); s.alphaToCoverage = false; }
  return s;
}

export function onlyShapes(pass, renderer) {
  const all = new WeakMap(); const usual = pass.updateBefore;
  const of = (m) => {
    let e = all.get(m); if (!e || e.version !== m.version) { e?.s?.dispose(); e = { version: m.version, s: shapeOf(m) }; all.set(m, e); if (e.s) m.addEventListener('dispose', () => e.s.dispose()); }
    if (e.s) for (const k of LIVE) if (m[k] !== undefined && e.s[k] !== m[k] && (k !== 'alphaTest' || e.s.alphaTest > 0)) e.s[k] = m[k]; return e.s || m;
  };
  pass.updateBefore = function (frame) {
    const before = renderer.getRenderObjectFunction();
    renderer.setRenderObjectFunction((object, scene, camera, geometry, material, ...rest) => renderer.renderObject(object, scene, camera, geometry, of(material), ...rest));
    try { return usual.call(this, frame); } finally { renderer.setRenderObjectFunction(before); }
  };
  return pass;
}
