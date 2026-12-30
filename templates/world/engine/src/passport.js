// The clear screen: a passport page for the landmark, with the sunset picture, the stamp and the
// numbers of the walk, to share as an image; and "Play the next landmark", which opens the landmark picker.
import { t, lang } from './i18n/index.js';
import { LANDMARKS, landmarkNo } from './places/index.js';
import { BRAND } from './brand.js';
import { fitLines, fitSize } from './fit-text.js';

const SERIF = 'Georgia, "Times New Roman", "Songti SC", serif';
const SANS = '"Nunito", "PingFang SC", system-ui, sans-serif';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// weathers: ids to choose from for the next walk (empty: one weather only); onAgain gets the one that was picked
export function createPassport({ place, root, isTouch, weathers = [], onAgain, onExplore, cleared }) {
  root.innerHTML = `
  <div class="passport">
    <div class="pp-page pp-photo">
      <div class="pp-snap"><img alt=""><span class="tape a"></span><span class="tape b"></span>
        <div class="pp-stamp"><div class="ring"><span class="park"></span><span class="name"></span><span class="date"></span></div></div></div>
      <p class="pp-caption"></p>
    </div>
    <div class="pp-page pp-info">
      <p class="pp-kicker"></p>
      <p class="pp-no"></p>
      <h2 class="pp-title"></h2>
      <p class="pp-where"></p>
      <dl class="pp-stats"></dl>
      <p class="pp-line"></p>
      <div class="pp-actions">
        <button type="button" class="pp-next"></button>
        <button type="button" class="pp-share ghost"></button>
      </div>
      <p class="pp-more"><button type="button" class="link pp-explore"></button> · <button type="button" class="link pp-again"></button></p>
      <div class="pp-weather" hidden><p>${esc(t('menu.reset.weather'))}</p><div>${weathers.map((w) => `<button type="button" data-weather="${esc(w)}">${esc(t(`weather.${w}.name`))}</button>`).join('')}</div></div>
    </div>
  </div>
  <div class="picker" hidden>
    <div class="pk-card">
      <button type="button" class="pk-close" aria-label="${esc(t('map.close'))}">×</button>
      <h3></h3><p class="pk-sub"></p>
      <ul class="pk-list"></ul>
      <p class="pk-note"></p>
    </div>
  </div>`;
  const $ = (s) => root.querySelector(s);
  const picker = $('.picker');
  const landmark = LANDMARKS.find((p) => p.key === place.slug);
  let data = null;

  const fill = () => {
    $('.pp-kicker').textContent = t('pp.kicker');
    $('.pp-no').textContent = landmark.no ? landmarkNo(landmark.no) : '';
    $('.pp-title').textContent = t('stamp.name');
    $('.pp-where').textContent = t('pp.where');
    $('.pp-caption').textContent = t('pp.caption');
    $('.pp-stamp .park').textContent = t('stamp.park');
    $('.pp-stamp .name').textContent = t('stamp.name');
    $('.pp-line').textContent = t('ending.text');
    $('.pp-next').textContent = t('pp.next'); if (LANDMARKS.length < 2) $('.pp-next').style.display = 'none';
    $('.pp-share').textContent = t('pp.share');
    $('.pp-explore').textContent = t('ending.explore');
    $('.pp-again').textContent = t('ending.again');
    $('.picker h3').textContent = t('pk.title');
    $('.pk-sub').textContent = t('pk.sub');
    $('.pk-note').textContent = t('pk.note');
  };
  fill();

  const show = (d) => {
    data = d;
    $('.pp-snap img').src = d.photo || place.passport.fallbackImage;
    $('.pp-stamp .date').textContent = d.date;
    const rows = [
      [t('pp.time'), d.time], [t('pp.tasks'), `${d.tasks} / ${d.tasks}`],
      [t('pp.photos'), String(d.photos)], [t('pp.notes'), String(d.notes)],
    ];
    $('.pp-stats').innerHTML = rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    root.classList.add('show');
  };

  // ---- the landmark picker: the one just cleared, the others in the works (grey, like the locked ones on the map)
  const openPicker = () => {
    const done = new Set(LANDMARKS.filter((p) => cleared(p.stamp)).map((p) => p.key));
    $('.pk-list').innerHTML = LANDMARKS.map((p) => {
      const state = done.has(p.key) ? 'done' : p.open ? 'open' : 'soon';
      const tag = t(`pk.${state}`);
      return `<li><button type="button" class="pk ${state}" data-key="${p.key}" ${state === 'soon' ? 'aria-disabled="true"' : ''}>
        <span class="pk-img" style="background-image:url('${p.img}')"></span>
        ${p.no ? `<i class="pk-no">${landmarkNo(p.no)}</i>` : ''}<b>${esc(t(`place.${p.key}`))}</b><small>${esc(tag)}</small></button></li>`;
    }).join('');
    picker.hidden = false;
    requestAnimationFrame(() => picker.classList.add('show'));
  };
  const closePicker = () => { picker.classList.remove('show'); setTimeout(() => { picker.hidden = true; }, 250); };
  $('.pk-list').addEventListener('click', (e) => {
    const b = e.target.closest('.pk'); if (!b) return;
    const p = LANDMARKS.find((q) => q.key === b.dataset.key);
    if (!p.open) { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); return; }
    if (p !== landmark) { location.href = p.play + (lang === 'en' ? '' : `${p.play.includes('?') ? '&' : '?'}lang=${lang}`); return; }
    closePicker(); again();                           // this very trail: walk it again from the start
  });
  $('.pk-close').addEventListener('click', closePicker);
  picker.addEventListener('click', (e) => { if (e.target === picker) closePicker(); });
  $('.pp-next').addEventListener('click', openPicker);
  $('.pp-explore').addEventListener('click', () => { root.classList.remove('show'); onExplore(); });
  // walking it again: with several weathers the page asks for one first, and that click starts the walk
  const ask = $('.pp-weather');
  const again = (w) => {
    if (weathers.length && !w) { ask.hidden = false; ask.scrollIntoView({ block: 'nearest' }); return; }
    root.classList.remove('show'); ask.hidden = true; onAgain(w);
  };
  $('.pp-again').addEventListener('click', () => { if (ask.hidden) again(); else ask.hidden = true; });
  ask.addEventListener('click', (e) => { const b = e.target.closest('[data-weather]'); if (b) again(b.dataset.weather); });
  $('.pp-share').addEventListener('click', () => share());

  // ---- the page as one picture (portrait, for phones and social posts)
  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  const share = async () => {
    if (!data) return;
    const W = 1080; const H = 1350;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#F3EAD6'; g.fillRect(0, 0, W, H);
    // paper grain
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(120, 90, 50, ${Math.random() * 0.05})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    g.strokeStyle = 'rgba(140, 100, 60, .35)'; g.lineWidth = 3; g.strokeRect(36, 36, W - 72, H - 72);
    // the picture, slightly turned, with a white border
    const img = await loadImg(data.photo || place.passport.fallbackImage);
    g.save(); g.translate(W / 2, 430); g.rotate(-0.025);
    g.fillStyle = '#FFFDF8'; g.shadowColor = 'rgba(60,40,20,.3)'; g.shadowBlur = 24; g.fillRect(-440, -300, 880, 600); g.shadowBlur = 0;
    if (img) { const s = Math.max(840 / img.width, 560 / img.height); const iw = img.width * s; const ih = img.height * s; g.save(); g.beginPath(); g.rect(-420, -280, 840, 560); g.clip(); g.drawImage(img, -iw / 2, -ih / 2, iw, ih); g.restore(); }
    g.restore();
    g.textAlign = 'center'; g.fillStyle = '#B8432E'; g.font = `700 26px ${SANS}`;
    g.fillText(t('pp.kicker').toUpperCase(), W / 2, 805);
    g.fillStyle = '#8A7156'; g.font = `700 28px ${SERIF}`; if (landmark.no) g.fillText(landmarkNo(landmark.no), W / 2, 855);
    const measure = (s, size) => { g.font = `700 ${size}px ${SERIF}`; return g.measureText(s).width; };
    const titleSize = fitSize(measure, t('stamp.name'), 940, 76);
    g.fillStyle = '#3B2A1E'; g.font = `700 ${titleSize}px ${SERIF}`; g.fillText(t('stamp.name'), W / 2, 925);
    g.font = `500 30px ${SANS}`; g.fillStyle = '#6B5440'; g.fillText(t('pp.where'), W / 2, 972);
    // the numbers
    const rows = [[t('pp.time'), data.time], [t('pp.photos'), String(data.photos)], [t('pp.notes'), String(data.notes)]];
    rows.forEach(([k, v], i) => {
      const x = W / 2 + (i - 1) * 260;
      g.fillStyle = '#3B2A1E'; g.font = `700 46px ${SERIF}`; g.fillText(v, x, 1060);
      g.fillStyle = '#8A7156'; g.font = `600 24px ${SANS}`; g.fillText(k, x, 1098);
    });
    // the stamp over the corner of the picture
    g.save(); g.translate(W - 230, 690); g.rotate(-0.2); g.globalAlpha = 0.88;
    g.strokeStyle = '#C8473A'; g.fillStyle = '#C8473A'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 130, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 116, 0, Math.PI * 2); g.stroke();
    const park = t('stamp.park').toUpperCase(); const parkSize = fitSize((s, size) => { g.font = `700 ${size}px ${SANS}`; return g.measureText(s).width; }, park, 190, 17);
    g.font = `700 ${parkSize}px ${SANS}`; g.fillText(park, 0, -52);
    const inRing = fitLines(measure, t('stamp.name'), 204, [36, 28, 22, 18]); const step = inRing.size * 1.08;      // a long name takes several lines, between the same two rules
    g.font = `700 ${inRing.size}px ${SERIF}`; inRing.lines.forEach((l, i) => g.fillText(l, 0, (inRing.lines.length === 1 ? 10 : -3 + inRing.size * 0.35) + (i - (inRing.lines.length - 1) / 2) * step));
    const more = Math.max(0, (inRing.lines.length * step - 56) / 2);
    g.fillRect(-90, -34 - more, 180, 3); g.fillRect(-90, 26 + more, 180, 3);
    g.font = `700 20px ${SANS}`; g.fillText(data.date, 0, 64);
    g.restore();
    g.fillStyle = '#8A7156'; g.font = `600 28px ${SANS}`; g.fillText([BRAND.name, BRAND.site].filter(Boolean).join('  ·  '), W / 2, H - 80);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    if (!blob) return;
    const name = `${BRAND.file}-passport-${place.slug}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: BRAND.name, text: t('pp.shareText'), url: `${BRAND.url}/${place.slug}` }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };

  return { show, hide: () => root.classList.remove('show'), openPicker, share, isOpen: () => root.classList.contains('show') };
}
