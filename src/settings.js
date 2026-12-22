import { LANGS, language, speak } from './lang.js';
import { prefs, resetPrefs, setPref, TINTS } from './prefs.js';
import { keyGroups, PAD_TIP, tryOut } from './pad.js';

// The settings: five tabs, each row says what it does in one sentence. The lobby, the pause of the Depot and the pause of the war all show
// this same panel. `keys`: the lists of keys of the page it stands on.

const h = (tag, cls = '', ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e; }, pc = (v) => `${Math.round(v * 100)}%`;
let open = 'Language';

export function settings({ input, picture, keys = [] }) {
  const root = h('div', 'set'), tabs = h('div', 'set-tabs'), page = h('div', 'set-page'), live = []; tabs.setAttribute('role', 'tablist');
  const row = (name, what, ...c) => { const s = h('small'), set = () => { s.textContent = typeof what === 'function' ? what() : what; }; set(); live.push(set); const r = h('div', 'set-row', h('div', '', h('b', '', name), s), h('div', '', ...c)); r.name = name; return r; };
  const pick = (name, list, get, put, cls = 'set-pick') => { const d = h('div', cls); d.setAttribute('role', 'radiogroup'); d.setAttribute('aria-label', name); const all = list.map(([t, v]) => { const b = h('button', '', t); b.type = 'button'; b.setAttribute('role', 'radio'); b.onclick = () => { put(v); tell(); }; b.v = v; return b; }), show = () => all.forEach((b) => b.setAttribute('aria-checked', String(b.v === get()))); show(); live.push(show); d.append(...all); return d; };
  const slide = (k, name, min, max, step, show) => { const i = h('input'), o = h('output'); Object.assign(i, { type: 'range', min, max, step }); i.setAttribute('aria-label', name); const set = () => { i.value = prefs[k]; o.textContent = show(prefs[k]); }; set(); live.push(set); i.oninput = () => { setPref({ [k]: +i.value }); o.textContent = show(prefs[k]); }; return h('div', 'set-slide', i, o); };
  const yes = (name, get, put) => pick(name, [['On', true], ['Off', false]], get, put), tell = () => { for (const f of live) f(); };
  const PAGES = {
    Language: () => { const d = pick('Language', Object.entries(LANGS).map(([k, n]) => [n, k]), language, (l) => speak(l).then(tell), 'set-langs'); d.setAttribute('translate', 'no'); return [d, h('small', '', 'All text changes at once, also in the middle of a round.')]; },
    Sound: () => [row('Volume', 'Everything you hear', slide('volume', 'Volume', 0, 1, 0.05, pc)), row('Music', 'In the headquarters, on the way to the battle, and in the last two minutes of a close round', slide('music', 'Music', 0, 1, 0.05, pc)), row('Wind, rain and sea', 'The sounds in the background. Lower them to hear footsteps better', slide('ambience', 'Wind, rain and sea', 0, 1, 0.05, pc))],
    Controls: () => {
      const auto = row('Shoot by itself', 'The gun fires when your pointer stays on an enemy', yes('Shoot by itself', () => input.auto, (v) => input.setAuto(v))), help = row('Help with aiming', 'How firmly the crosshair stays on whoever you point at', pick('Help with aiming', [['Normal', 'full'], ['A little', 'little']], () => prefs.help, (v) => setPref({ help: v }))), pace = row('Finger speed', 'Slow fingers stay precise, quick ones go further', slide('touch', 'Finger speed', 0.4, 2.5, 0.05, (v) => `${v.toFixed(2)}×`)), field = tryOut(input), speed = row('Pointer speed', 'How far the pointer goes when you move your hand', slide('mouse', 'Pointer speed', 0.3, 2.5, 0.05, (v) => `${v.toFixed(2)}×`)), show = () => { for (const r of [auto, help, pace, field]) r.hidden = !input.pad; speed.hidden = input.pad; field.start(); }; show(); requestAnimationFrame(() => field.start()); live.push(show); const eyes = h('div', 'set-eye', ...[12.5, 37.5, 62.5, 87.5].map((x) => { const s = h('span', '', h('i'), h('i'), h('i'), h('i'), h('u')); s.style.setProperty('--x', `${x}%`); return s; }));
      const tint = pick('Pointer colour', Object.keys(TINTS).map((k) => ['', k]), () => prefs.tint, (v) => setPref({ tint: v }), 'set-pick set-tint'); [...tint.children].forEach((b) => { b.style.setProperty('--t', TINTS[b.v]); b.setAttribute('aria-label', b.v[0].toUpperCase() + b.v.slice(1)); });
      return [row('I play with', () => (input.pad ? PAD_TIP : 'On a laptop without a mouse, choose Touchpad: it helps you aim'), pick('I play with', [['Mouse', false], ['Touchpad', true]], () => input.pad, (v) => input.setPad(v))), field, pace, help, auto, speed, row('Pointer size', 'Make it bigger if you lose sight of it', slide('size', 'Pointer size', 0.7, 2, 0.1, pc)), row('Pointer colour', 'This is how it looks on sand, snow, grass and at night', tint, eyes)];
    },
    Screen: () => {
      const L = { low: 'Low', medium: 'Medium', high: 'High' };
      return [row('Picture quality', () => (picture.look === 'auto' ? `Automatic chose ${L[picture.own]} for this computer` : 'Lower is faster, higher is prettier'), pick('Picture quality', [['Automatic', 'auto'], ['Low', 'low'], ['Medium', 'medium'], ['High', 'high']], () => picture.look, (look) => picture.set({ look }))),
        row('Frames per second', 'Higher moves smoother. Lower keeps your computer cool and quiet', pick('Frames per second', [['30', 30], ['60', 60], ['120', 120], ['No limit', 0]], () => picture.rate, (rate) => picture.set({ rate }))),
        row('Full screen', 'Hides the browser around the game', yes('Full screen', () => !!document.fullscreenElement, (v) => { (v ? document.documentElement.requestFullscreen() : document.fullscreenElement ? document.exitFullscreen() : Promise.resolve()).then(tell, () => {}); })),
        row('Screen shake', 'How much explosions shake the picture', slide('shake', 'Screen shake', 0, 1, 0.05, pc)),
        row('Blood', 'Full: heavy blasts also tear bodies apart. Off: dust instead of blood', pick('Blood', [['Off', 'off'], ['Some', 'some'], ['Full', 'full']], () => prefs.gore, (gore) => setPref({ gore })))];
    },
  };
  if (keys.length) PAGES.Keys = () => { const box = h('div'); box.id = 'keys'; const set = () => keyGroups(box, keys, input.pad); set(); live.push(set); return [box]; };
  if (!PAGES[open]) open = 'Language'; const draw = () => { live.length = 0; page.replaceChildren(...PAGES[open]()); for (const b of tabs.children) b.setAttribute('aria-selected', String(b.v === open)); };
  tabs.append(...Object.keys(PAGES).map((k) => { const b = h('button', '', k); b.type = 'button'; b.v = k; b.setAttribute('role', 'tab'); b.onclick = () => { open = k; draw(); }; return b; }));
  const back = h('button', '', 'Back to the standard settings'); back.type = 'button'; back.onclick = () => { resetPrefs(); picture.set({ look: 'auto', rate: 60 }); input.setAuto(true); tell(); }; draw();
  const hear = () => { if (root.isConnected) tell(); }; for (const e of ['pad', 'auto']) addEventListener(e, hear); document.addEventListener('fullscreenchange', hear); root.append(tabs, page, h('div', 'set-foot', back)); return root;
}
