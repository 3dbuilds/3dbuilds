// Visitor statistics (brand.js says which), loaded only with the visitor's consent. The choice is shared with the site
// (same origin): it is kept as "yes" or "no". The question is asked on the start screen only.
import { BRAND, KEYS } from './brand.js';

const KEY = KEYS.consent;
const get = () => { try { return localStorage.getItem(KEY); } catch (err) { return null; } };
const set = (v) => { try { localStorage.setItem(KEY, v); } catch (err) { /* blocked storage: ask again next visit */ } };

function load() {
  if (document.getElementById('pvuv')) return;
  const s = document.createElement('script');
  s.id = 'pvuv';
  s.defer = true;
  s.src = BRAND.stats.src;
  s.dataset.site = BRAND.stats.site;
  s.dataset.api = BRAND.stats.api;
  s.dataset.sensors = 'off';
  document.head.appendChild(s);
}

export function initConsent(el) {
  if (!BRAND.stats) return;
  const choice = get();
  if (choice === 'yes') { load(); return; }
  if (choice === 'no' || !el) return;
  el.hidden = false;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    set(b.dataset.v);
    el.hidden = true;
    if (b.dataset.v === 'yes') load();
  });
}
