import { inject } from './settings.css.js';

// The game is written in English. In another language every text is swapped on its way to the screen: whatever lands in the page
// is noticed and replaced before it is drawn, and what is written on the maps goes through the same table. So no other file has to know
// about it: write English, then run `node tools/lang.mjs missing it` to see what still needs a translation in src/langs/.
// {} in the table stands for whatever changes: "Take {}". {1} and {2} put the parts in another order.

export const LANGS = { en: 'English', it: 'Italiano', es: 'Español', fr: 'Français', de: 'Deutsch' };
const KEY = 'nml-lang', FILES = import.meta.glob('./langs/*.js'), cache = new Map(), missing = new Set(); let now = 'en', D = {}, P = [], CAPS = new Map(), probe = 0;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const SPLIT = /(\n+|(?<=[.!?]) | · )/;

const compile = () => {
  // A long explanation is often shown with something else behind it, so each of its sentences is known on its own too.
  for (const [k, v] of Object.entries(D)) { const a = k.split(SPLIT), b = v.split(SPLIT); if (a.length > 1 && a.length === b.length) a.forEach((s, i) => { if (!(i % 2) && s.length > 5 && D[s] === undefined) D[s] = b[i]; }); }
  CAPS = new Map(Object.entries(D).filter(([k]) => k.length < 14).map(([k, v]) => [k.toUpperCase(), v.toUpperCase()]));
  P = Object.entries(D).filter(([k]) => k.includes('{')).map(([k, v]) => { const bits = k.split(/\{\w*\}/); return { re: new RegExp(`^${bits.map(esc).join('(.+?)')}$`, 's'), v, n: bits.join('').length, first: bits[0], loose: bits.join('').length < 8 }; }).sort((a, b) => b.n - a.n); cache.clear(); missing.clear();
};
const fill = (v, m) => { let i = 0; return v.replace(/\{(\d?)\}/g, (_, n) => say(m[n ? +n : ++i] ?? '')); };
const work = (s) => {
  if (D[s] !== undefined) return D[s];
  const many = /[.!?] |\n/.test(s);
  for (const p of P) { if (!s.startsWith(p.first) || (p.loose && many)) continue; const m = p.re.exec(s); if (!m) continue; if (p.loose) { probe++; const ok = m.slice(1).every((x) => !/[A-Za-z]{2}/.test(x) || say(x) !== x || /^\p{Lu}[^.!?]{0,26}$/u.test(x)); probe--; if (!ok) continue; } return fill(p.v, m); }
  const up = /^([A-Z ]{3,14}?)( [\d:]+)?$/.exec(s); if (up && CAPS.has(up[1])) return CAPS.get(up[1]) + (up[2] || '');
  // Several sentences in one: each on its own.
  const L = s.split(SPLIT); if (L.length > 1) return L.map((x, i) => (i % 2 ? x : say(x))).join(''); if (!probe) missing.add(s); return s;
};
/** The same text in the player's language. */
export function say(s) {
  if (now === 'en' || typeof s !== 'string' || !/[A-Za-z]{2}/.test(s)) return s; let r = cache.get(s); if (r !== undefined) return r;
  const a = s.search(/\S/), b = s.trimEnd().length, core = s.slice(a, b).replace(/[ \t]+/g, ' '); r = s.slice(0, a) + work(core) + s.slice(b); if (cache.size > 4000) cache.clear(); cache.set(s, r); return r;
}
export const language = () => now;

// --- the page ---------------------------------------------------------------------------------------------------------------------------
const ATTR = ['aria-label', 'placeholder', 'title', 'alt'], RAW = new WeakMap();       // node -> [the English, what stands there now]
const node = (n) => { const d = n.data, r = RAW.get(n); if (r && d === r[1]) return; if (n.parentElement?.closest('style, script, [translate=no]')) return; const t = say(d); RAW.set(n, [d, t]); if (t !== d) n.data = t; };
const attrs = (e) => { let r = RAW.get(e); for (const k of ATTR) { const d = e.getAttribute(k); if (!d) continue; if (r?.[k]?.[1] === d) continue; const t = say(d); if (!r) RAW.set(e, (r = {})); r[k] = [d, t]; if (t !== d) e.setAttribute(k, t); } };
const each = (root, fn) => { if (root.nodeType === 3) { fn(root, 0); return; } if (root.nodeType !== 1) return; const w = document.createTreeWalker(root, 5); let n = root; do fn(n, n.nodeType === 1); while ((n = w.nextNode())); };
const swap = (root) => each(root, (n, el) => (el ? attrs(n) : node(n)));
let eye = null;
const watch = () => {
  if (eye) return; eye = new MutationObserver((L) => { if (now === 'en') return; for (const m of L) if (m.type === 'childList') m.addedNodes.forEach(swap); else if (m.type === 'attributes') attrs(m.target); else node(m.target); });
  eye.observe(document.documentElement, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTR });
  const C = CanvasRenderingContext2D.prototype; for (const k of ['fillText', 'strokeText', 'measureText']) { const old = C[k]; C[k] = function (s, ...r) { return old.call(this, now === 'en' ? s : say(s), ...r); }; }
};
/** Another language, at once and for the next visit. */
export async function speak(l, keep = true) {
  if (!LANGS[l]) l = 'en'; if (keep) try { localStorage.setItem(KEY, l); } catch { /* private window: until the tab closes */ }
  const back = []; if (now !== 'en') each(document.documentElement, (n, el) => { const r = RAW.get(n); if (!r) return; if (el) { for (const k in r) if (n.getAttribute(k) === r[k][1]) back.push(() => n.setAttribute(k, r[k][0])); } else if (n.data === r[1]) back.push(() => { n.data = r[0]; }); });
  const d = l === 'en' ? {} : { ...(await FILES[`./langs/${l}.js`]()).default }; now = 'en'; for (const f of back) f(); eye?.takeRecords(); each(document.documentElement, (n) => RAW.delete(n));
  now = l; D = d; compile(); document.documentElement.lang = l; if (l !== 'en') { watch(); swap(document.documentElement); } dispatchEvent(new Event('lang'));
}
inject(); let want = null; try { want = localStorage.getItem(KEY); } catch { /* no storage */ } if (!LANGS[want]) want = (navigator.languages || [navigator.language || 'en']).map((x) => x.slice(0, 2)).find((x) => LANGS[x]) || 'en';
if (want !== 'en') await speak(want, false); globalThis.__missing = missing;
