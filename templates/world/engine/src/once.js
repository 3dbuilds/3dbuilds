// three's shade in corners (GTAONode) and its blur (GaussianBlurNode) make their own material anew whenever any material that reads them is made. Every new kind of thing in the scene so costs their
// programs once more: twenty times over behind the loading picture, and once in the middle of a ride for every kind met later. Nothing in them depends on who asks, so once is enough.
//   const aoPass = once(ao(…))
export function once(node) {
  const make = node.setup; let made = null; let kept = null;
  node.setup = function (builder) {
    const p = builder.getNodeProperties(this); if (made) { Object.assign(p, kept); return made; }      // what it hangs on has to be known to every builder: its own pass is drawn first through that
    const before = new Set(Object.keys(p)); made = make.call(this, builder); kept = Object.fromEntries(Object.entries(p).filter(([k]) => !before.has(k))); return made;
  };
  return node;
}
