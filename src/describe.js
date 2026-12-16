// Summarise a replicad shape: size, volume, face count and a render mesh.
export function describe(r, shape, { tolerance = 0.05, angularTolerance = 15 } = {}) {
  const [mn, mx] = shape.boundingBox.bounds;
  let volume = null;
  try { volume = r.measureVolume(shape); } catch { /* some shapes have no volume */ }
  const m = shape.mesh({ tolerance, angularTolerance });
  return {
    size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]],
    volume,
    faces: shape.faces.length,
    mesh: {
      vertices: new Float32Array(m.vertices),
      normals: new Float32Array(m.normals),
      triangles: new Uint32Array(m.triangles),
    },
  };
}
