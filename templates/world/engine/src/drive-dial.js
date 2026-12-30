// The small number that says how fast the car goes: quiet, in the hand of the rest of the screen, no instrument. Shown at the wheel only.
import './drive-dial.css';
import { dial } from './drive-feel.js';

export function createDial(units) {
  const hud = document.getElementById('hud'); let el = document.getElementById('dial'); if (!hud) return { show() {} };
  if (!el) { el = document.createElement('div'); el.id = 'dial'; el.dir = 'ltr'; el.setAttribute('aria-hidden', 'true'); el.append(document.createElement('b'), document.createElement('span')); hud.append(el); }
  const [number, unit] = el.children; let was = null; let at = 0;
  return { show(v) {
    if (v === null) { if (was !== null) { was = null; el.classList.remove('show'); } return; }
    const [n, u] = dial(v, units); const now = performance.now(); if (was === n || (was !== null && now - at < 120)) return; if (was === null) { unit.textContent = u; el.classList.add('show'); } was = n; at = now; number.textContent = n;
  } };
}
