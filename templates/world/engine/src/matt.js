// Leaves, grass and bark do not shine. The standard material mirrors the sky at a flat angle however rough it is, so a tree against the sun turns white on the side one looks along.
// matt(material) takes that away; everything else about the material stays. For a MeshStandardNodeMaterial, before it is first drawn
import { float, specularColor, specularColorBlended, specularF90, vec3 } from 'three/tsl';
export function matt(material) {
  const key = material.customProgramCacheKey; material.customProgramCacheKey = function matted() { return `${key.call(this)}matt`; };
  material.setupSpecular = () => { specularColor.assign(vec3(0)); specularColorBlended.assign(vec3(0)); specularF90.assign(float(0)); }; return material;
}
