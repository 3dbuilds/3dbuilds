// A sharp screen or a big window does not cost more than the limit; a plain small one is drawn as it is.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { sharpness } from '../../engine/src/sharpness.js';
const dots = (tier, w, h, s) => w * h * sharpness(tier, w, h, s) ** 2;
test('a plain screen of usual size is drawn dot for dot', () => { for (const [w, h] of [[1280, 720], [1440, 800], [1920, 1080]]) assert.equal(sharpness('high', w, h, 1), 1); assert.equal(sharpness('low', 390, 844, 3), 1.1); });
test('a sharp screen and a big window stay within the limit', () => { for (const t of ['high', 'mid', 'low']) for (const [w, h] of [[1280, 720], [1512, 860], [1920, 1080]]) assert.ok(dots(t, w, h, 2) <= 2.2e6, `${t} ${w}`); });
test('never so few that letters on signs are lost, and never more than the screen has', () => { assert.equal(sharpness('high', 5120, 2880, 2), 0.75); assert.equal(sharpness('high', 200, 200, 1), 1); assert.equal(sharpness('high', 800, 600, 0), 1); });
