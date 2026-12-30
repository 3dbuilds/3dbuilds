// Long names on a picture drawn with canvas, which neither wraps nor stops at an edge. `measure(text, size)` gives the width in pixels.

/** The size at which `text` fits into `width` on one line: `size` itself if it does already. */
export function fitSize(measure, text, width, size) {
  const w = measure(text, size); return w <= width ? size : Math.floor(size * width / w);
}

// where a line may end: at spaces; without any (Chinese, Japanese, Thai) between words, and never at a word joiner (i18n keep())
function pieces(text) {
  if (/\s/.test(text.trim())) return text.trim().split(/(?<=\s)(?=\S)/);
  const parts = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].map((s) => s.segment) : [text];
  return parts.reduce((all, p) => { if (all.length && (p.startsWith('\u2060') || all[all.length - 1].endsWith('\u2060'))) all[all.length - 1] += p; else all.push(p); return all; }, []);
}

/** `text` in as few lines as fit into `width`, smaller the more there are: { size, lines }. One line at sizes[0] if that fits. */
export function fitLines(measure, text, width, sizes) {
  const parts = pieces(text);
  const fill = (size, w) => parts.reduce((all, p) => { const last = all[all.length - 1]; if (last !== undefined && measure((last + p).trimEnd(), size) <= w) all[all.length - 1] = last + p; else all.push(p); return all; }, []).map((l) => l.trim());
  for (let n = 1; n <= sizes.length; n++) {
    const size = sizes[n - 1]; let lines = fill(size, width);
    if (lines.length > n || lines.some((l) => measure(l, size) > width)) continue;
    for (let w = width - 8; w > 0; w -= 8) { const even = fill(size, w); if (even.length > lines.length || even.some((l) => measure(l, size) > w)) break; lines = even; }     // lines of about the same length
    return { size, lines };
  }
  return { size: fitSize(measure, text, width, sizes[0]), lines: [text] };
}
