// The graphics chip makes a program for every kind of thing the first time it is drawn, once for the picture and once for its shadow, and that frame stands still. So behind the loading picture
// one thing of every kind is drawn wherever it stands, also behind the lens and too far away. Not everything: a wood of 400 trees is one or two kinds.
//   const back = warm(scene); …draw two pictures…; back()
/** What decides the program: the material, how the shape is stored, and how it is drawn */
export const kindOf = (o) => { const m = [o.material].flat().map((q) => q?.uuid).join('+'); const g = o.geometry; return [m, Object.keys(g?.attributes || {}).sort().join(), g?.index ? 'i' : '', Object.keys(g?.morphAttributes || {}).length ? 'm' : '', o.isInstancedMesh ? (o.instanceColor ? 'nc' : 'n') : '', o.isBatchedMesh ? 'b' : '', o.isSkinnedMesh ? 's' : '', o.castShadow ? 'c' : '', o.receiveShadow ? 'r' : ''].join('|'); };
export function warm(scene) {
  const seen = new Set(); const undo = [];
  const look = (o) => {
    // the further shapes of a thing that has several (LOD) are hidden until one is far enough away: they count too. What a game has hidden itself stays hidden
    if (o.isLOD) { if (!o.visible) return; const auto = o.autoUpdate; const was = o.levels.map((l) => l.object.visible); o.autoUpdate = false; undo.push(() => { o.autoUpdate = auto; o.levels.forEach((l, i) => { l.object.visible = was[i]; }); }); for (const l of o.levels) { const n = seen.size; l.object.visible = true; look(l.object); if (seen.size === n) l.object.visible = false; } return; }
    if (!o.visible) return; if (o.isMesh && o.geometry && o.material) { const k = kindOf(o); if (!seen.has(k)) { seen.add(k); if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => { o.frustumCulled = true; }); } } } for (const c of o.children) look(c);
  };
  look(scene); const back = () => { while (undo.length) undo.pop()(); }; back.kinds = seen.size; return back;
}
