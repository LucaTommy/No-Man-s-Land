import { MAPS } from '../hub.js';
import { BATTLES, TIPS } from '../lobby/data.js';

// The loading screen of a battle: where you are going, what to do there, how far it is. The picture moves in a worker (worker.js); without one
// the still of the same scene stays, moved by the graphics card alone. The bar is also moved by the graphics card, so it goes on while the page is
// busy: each step of the work takes as long as it took last time on this computer, and the bar never runs ahead of the step it is in.
const $ = (s) => document.querySelector(s), box = $('#load'), KEY = 'nml-load', get = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const find = (q) => { const p = new URLSearchParams(q.replace(/^.*\?/, '')), id = p.get('map'); return MAPS.find((m) => m.id === id) || (p.get('era') === 'modern' ? MAPS.find((m) => m.id === 'port-meridian') : MAPS[0]); };
const PARTS = [['files', 5000, 'Loading'], ['land', 3800, 'Building the battlefield'], ['tools', 2600, 'Handing out the weapons'], ['men', 1500, 'Calling the soldiers'], ['start', 2200, 'Moving to the front']];
let map = find(location.search), worker = null, at = 0, since = performance.now(), used = {}, over = false;

const fill = (m) => {
  const B = BATTLES[m.id], el = (t, x) => { const e = document.createElement(t); e.textContent = x; return e; }; $('#load-pic').style.backgroundImage = `url(load/${m.id}.jpg)`; $('#load-place').textContent = B.place; $('#load h1').textContent = m.name; $('#load-rule').textContent = B.rule[0]; $('#load-steps').replaceChildren(...B.rule[1].map((s) => el('li', s)));
  const n = Math.floor(Math.random() * TIPS.length); $('#load-tips').replaceChildren(...[0, 1, 2, 3, 4].map((i) => el('p', TIPS[(n + i) % TIPS.length])));
};
const size = () => { const w = innerWidth, h = innerHeight; return [w, h, Math.min(devicePixelRatio, 1.5, Math.sqrt(1.1e6 / (w * h)))]; };
let first; /** The little scene is here: before that nothing else is fetched, or it would wait at the end of two hundred files. At most a second and a half. */
export const early = new Promise((ok) => { first = ok; });
const begin = () => {
  const cv = document.createElement('canvas'), cut = matchMedia('(prefers-reduced-motion: reduce)').matches; if (cut || !cv.transferControlToOffscreen || !globalThis.Worker) { first(); return; }
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); worker.onerror = () => { stop(); }; worker.onmessage = ({ data }) => { if (data === 'here') first(); else if (data === 'ready') { cv.classList.add('on'); box.classList.add('live'); } else { console.warn(data); stop(); } };
    $('#load-pic').after(cv); const o = cv.transferControlToOffscreen(); worker.postMessage({ canvas: o, id: map.stage || map.id, pack: new URL(`models/stage/${map.stage || map.id}.bin`, location.href).href, at: size() }, [o]); setTimeout(first, 1500); addEventListener('resize', fit);
  } catch { stop(); }
};
const fit = () => worker?.postMessage({ size: size() }), stop = () => { removeEventListener('resize', fit); worker?.terminate(); worker = null; first(); $('#load canvas')?.remove(); };      // the thread goes, and with it all it had on the graphics card
const bar = (to, ms) => { const b = $('#load-bar i'); b.style.transition = `transform ${Math.round(ms)}ms ${ms > 900 ? 'cubic-bezier(.25,.5,.6,.96)' : 'ease-out'}`; b.style.transform = `scaleX(${to})`; };
const last = get()[map.id] || {}, times = PARTS.map(([k, ms]) => Math.max(150, last[k] || ms)), whole = times.reduce((a, b) => a + b, 0), end = (i) => times.slice(0, i + 1).reduce((a, b) => a + b, 0) / whole;

/** So much of the files is here. */
export const files = (k) => { if (!at) bar(end(0) * k, 500); };
/** The next step of the work begins. Waits until the page has been drawn, so that the words and the bar are there before it gets busy. */
export async function begins(name) {
  const i = PARTS.findIndex(([k]) => k === name), now = performance.now(); used[PARTS[at][0]] = now - since; at = i; since = now; $('#status').textContent = PARTS[i][2]; bar(end(i) * 0.985, times[i]); await Promise.race([new Promise((r) => requestAnimationFrame(() => setTimeout(r))), new Promise((r) => setTimeout(r, 90))]);
}
/** The screen comes back to take you to another battle: an address like ?map=fjord. */
export const going = (q) => { map = find(q); fill(map); };

fill(map); begin(); let shown = true; new MutationObserver(() => {
  if (box.hidden === !shown) return; shown = !box.hidden; if (shown) { box.classList.add('again'); return; }
  stop(); if (over) return; over = true; if (at === PARTS.length - 1) { used[PARTS[at][0]] = performance.now() - since; try { localStorage.setItem(KEY, JSON.stringify({ ...get(), [map.id]: Object.fromEntries(Object.entries(used).map(([k, v]) => [k, Math.round(v)])) })); } catch { /* private window */ } }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const v = document.createElement('div'); v.style.cssText = 'position:fixed;inset:0;background:#15110d;z-index:50;pointer-events:none'; document.body.append(v); v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' }).onfinish = () => v.remove(); }
}).observe(box, { attributes: true, attributeFilter: ['hidden'] });
