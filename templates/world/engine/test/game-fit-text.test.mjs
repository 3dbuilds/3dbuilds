// Long names on the shared passport picture: game/src/fit-text.js.
import test from "node:test";
import assert from "node:assert/strict";
import { fitLines, fitSize } from "../src/fit-text.js";

const measure = (s, size) => [...s.replace(/\u2060/g, "")].reduce((w, c) => w + (/[\u3000-\u9fff]/.test(c) ? 1 : 0.55), 0) * size;
const sizes = [36, 28, 22, 18];

test("a name that fits stays as it was", () => {
  assert.equal(fitSize(measure, "The Old Mill", 940, 76), 76); assert.deepEqual(fitLines(measure, "Lookout", 204, sizes), { size: 36, lines: ["Lookout"] });
});

test("a long name gets smaller or takes more lines, and loses no word", () => {
  const long = "Von der alten Brücke zum kleinen Turm"; assert.ok(measure(long, fitSize(measure, long, 940, 76)) <= 940);
  for (const name of [long, "Vom Hafen auf den hohen Berg", "从山脚的大\u2060桥走到小湖边", "Zu den drei Dampfschifffahrtsgesellschaftskapitänen"]) {
    const { size, lines } = fitLines(measure, name, 204, sizes);
    assert.equal(lines.join("").replace(/\s/g, ""), name.replace(/\s/g, "")); for (const l of lines) assert.ok(measure(l, size) <= 204 + 1, `${l} ${size}`);
    assert.ok(!lines.some((l) => l.startsWith("\u2060") || l.endsWith("\u2060")));
  }
});
