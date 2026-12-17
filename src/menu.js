import { THROWABLES } from './combat.js';
import { MOODS, ORDER } from './mood.js';
import { clamp, clamp01 } from './math.js';
import { ATTACHMENTS, SLOT_NAMES, options, cleanFits } from './attachments.js';

import { keyList, padSwitch, PAD_TIP } from './pad.js';
const $ = (s) => document.querySelector(s), KEY = 'depot-save';
/** Small element builder: el('button.primary', { onclick }, 'Text', child). */
const el = (spec, props = {}, ...kids) => { const [tag, ...cls] = spec.split('.'), e = document.createElement(tag); if (cls.length) e.className = cls.join(' '); for (const k in props) { if (k.startsWith('on') || k in { checked: 1, disabled: 1, value: 1, type: 1, min: 1, max: 1, step: 1, name: 1, src: 1, alt: 1, id: 1 }) e[k] = props[k]; else e.setAttribute(k, props[k]); } e.append(...kids.filter((k) => k !== null && k !== undefined)); return e; };

export const LEVELS = { easy: { label: 'Recruit', text: 'You take less damage, they aim worse', hurt: 0.62, spread: 1.35 }, normal: { label: 'Regular', text: 'The way the game is meant to be', hurt: 1, spread: 1 }, hard: { label: 'Veteran', text: 'You take more damage, they aim better', hurt: 1.5, spread: 0.7 } };
export const VESTS = { none: { label: 'No vest', text: 'Fastest and quietest, nothing stops a bullet', slots: 0, gear: 1.06, loud: 0.75 }, light: { label: 'Light vest', text: 'Two plates', slots: 2, gear: 1, loud: 1 }, heavy: { label: 'Heavy vest', text: 'Three plates, but you are slower and louder', slots: 3, gear: 0.91, loud: 1.4 } };
const SKINS = ['Soldier', 'SWAT', 'Infantry', 'Operative'], SIDEARMS = ['pistol_m1911a1', 'pistol_desert_eagle_50', 'rev_colt_python_357', 'sg_coach_sawed_off'], SLOTS = ['Main gun', 'Second gun', 'Sidearm', 'Knife'], BAG = 9, MOST = 5;
const BOMB_TEXT = { frag: 'Kills in the open, gets people out of cover', smoke: 'Blocks their view for 13 seconds', stun: 'Blinds and slows everyone close', molotov: 'Closes off a spot with fire' };
const KEYS = [['W A S D', 'Move, Shift to sprint'], ['Mouse', 'Aim, left to fire, right to aim and see further'], ['C or Space', 'Crouch behind cover; aim or fire to pop up'], ['R', 'Reload'], ['X', 'Put a new armour plate in'], ['1, 2, 3, 4, Q', 'Change weapon, last weapon'], ['Wheel', 'Camera closer or further, a scope sees furthest'], ['P', 'Touchpad controls'], ['V', 'Quick knife; from behind it kills silently'], ['Hold E', 'Resupply at the marked crate'], ['Enter', 'Start the next wave early'], ['Hold G, release', 'Aim and throw, right click to cancel'], ['F', 'Next throwable'], ['Hold H, release', 'Put a breaching charge on a wall'], ['H again', 'Set it off from a safe distance'], ['T', 'Flashlight'], ['Tab', 'Show what the enemy is thinking'], ['L, B', 'Change weather, slow motion'], ['Esc', 'Pause and free the mouse']];

const FRESH = () => ({ skin: 0, vest: 'light', knife: 'knife_combat', guns: ['rifle_m4a1_sopmod', 'sg_remington_870_tact', 'pistol_m1911a1'], fit: {}, all: false, bag: Object.fromEntries(Object.entries(THROWABLES).map(([k, t]) => [k, t.carry])), mood: null, level: 'normal', set: { volume: 0.8, ambience: 0.8, mouse: 1, shake: 1, numbers: true, quality: 'auto' }, records: { wave: 0, kills: 0, runs: 0, allKills: 0, shots: 0, hits: 0 } });
/** Choices and records, kept in this browser. Anything damaged or out of date falls back to the default. */
export function loadSave(ids, knives) {
  const s = FRESH(); let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first visit, or storage is switched off */ }
  const num = (v, a, b, d) => (Number.isFinite(v) ? clamp(v, a, b) : d); s.skin = num(o.skin, 0, 3, 0) | 0; s.all = o.all === true; s.fit = cleanFits(o.fit); if (knives.includes(o.knife)) s.knife = o.knife; if (o.vest in VESTS) s.vest = o.vest; if (o.mood in MOODS) s.mood = o.mood; if (o.level in LEVELS) s.level = o.level;
  if (Array.isArray(o.guns) && o.guns.length === 3 && o.guns.every((g, i) => ids.includes(g) && SIDEARMS.includes(g) === (i === 2)) && o.guns[0] !== o.guns[1]) s.guns = o.guns;
  if (o.bag) { const b = {}; let n = 0; for (const k in s.bag) n += b[k] = num(o.bag[k], 0, MOST, 0) | 0; if (n <= BAG) s.bag = b; }
  for (const k of ['volume', 'ambience', 'shake']) s.set[k] = num(o.set?.[k], 0, 1, s.set[k]); s.set.mouse = num(o.set?.mouse, 0.3, 2.5, 1); if (typeof o.set?.numbers === 'boolean') s.set.numbers = o.set.numbers; if (['auto', 'high', 'medium', 'low'].includes(o.set?.quality)) s.set.quality = o.set.quality;
  for (const k in s.records) s.records[k] = num(o.records?.[k], 0, 1e9, 0); return s;
}

/** Everything that is text and buttons: labels over the camp, side panels, pause and the end of a run. */
const act_tip = (input) => (input.pad ? `Point near an enemy and hold still. ${PAD_TIP}` : 'On a laptop without a mouse? Pick Touchpad.');
export class Menu {
  constructor({ save, guns, lobby, icons, act }) {
    Object.assign(this, { save, guns, lobby, icons, act }); this.panel = { w: 400, h: 320, sheet: false }; this.slot = 0; this.gun = null; this.view = 'home'; lobby.emit = (type, ...a) => this.on(type, ...a); this.url = {}; this.tab = 'gun'; this.icons2 = new Map(); this.pictures();
    this.pins = lobby.pins.map((p) => { const b = el('button.pin', { onclick: () => lobby.go(p.id) }, p.text); $('#pins').append(b); return [p, b]; });
    $('#deploy').onclick = () => act.deploy(); $('#back').onclick = () => this.back(); $('#kit').onclick = () => lobby.go('guns');
    $('#resume').onclick = () => act.resume(); $('#again').onclick = $('#over-again').onclick = () => act.again(); $('#camp').onclick = $('#over-camp').onclick = () => act.camp();
    const keys = () => $('#keys').replaceChildren(...keyList(KEYS, act.input.pad).flatMap(([k, t]) => [el('b', {}, k), el('span', {}, t)])); keys(); addEventListener('pad', keys);
    addEventListener('keydown', (e) => {
      if (!$('#over').hidden) { if (e.code === 'KeyR') act.again(); return; } if (!lobby.on || lobby.flying) return; if (e.code === 'Escape') this.back();
      if (this.gun && !(e.target?.type === 'range' || e.target?.type === 'radio') && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) this.step(e.code === 'ArrowLeft' ? -1 : 1);
    });
  }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* private window: choices last until the tab closes */ } }
  changed() { this.store(); this.act.apply(); this.pictures(); this.summary(); }
  /** Pictures of the guns, taken again when something was added to one. */
  pictures() { for (const g of this.guns) if (this.icons2.get(g) !== g.icon) { this.icons2.set(g, g.icon); this.url[g.def.id] = g.icon.toDataURL(); } }

  on(type, a, b) {
    if (type === 'enter') { this.view = 'home'; this.gun = null; $('#lobby').hidden = false; this.draw(); this.summary(); }
    else if (type === 'fly') $('#lobby').hidden = true; else if (type === 'deploy') this.act.deploy();
    else if (type === 'view') { this.view = a; this.gun = null; this.draw(); if (a !== 'home') $('#back').focus({ preventScroll: true }); }
    else if (type === 'gun') { this.view = 'guns'; this.gun = a; this.draw(); } else if (type === 'bomb') this.bomb(a, b); else if (type === 'person') { this.changed(); this.draw(); }
  }
  back() { if (this.view === 'home') return; this.lobby.go(this.gun ? 'guns' : 'home'); }
  /** Next or previous: guns stay among guns, knives among knives. */
  step(d) { const L = this.guns.filter((g) => !g.def.melee === !this.gun.melee), i = L.findIndex((g) => g.def.id === this.gun.id); this.lobby.pickId(L[(i + d + L.length) % L.length].def.id); }

  /** Called every frame while the camp is on screen. */
  frame(W, H) {
    const home = this.view === 'home', sheet = W < 900 || W < H, p = $('#panel'); if (sheet !== this.panel.sheet) $('#lobby').classList.toggle('sheet', sheet); this.panel.sheet = sheet; this.panel.w = p.offsetWidth || 400; this.panel.h = p.offsetHeight || 320;
    const put = []; for (const [pin, b] of this.pins) {                        // kept inside the window, and stacked when two would cover each other
      const hw = (pin.w ||= b.offsetWidth || 90) / 2 + 4, x = clamp(pin.x, hw + 6, W - hw - 6); let y = clamp(pin.y, 50, H - 10); for (const q of put) if (Math.abs(q.x - x) < q.hw + hw && Math.abs(q.y - y) < 38) y = q.y - 38; put.push({ x, y, hw });
      b.style.visibility = home ? 'visible' : 'hidden'; b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; b.classList.toggle('hot', !!pin.hot);
    }
    const u = this.lobby.hover, t = $('#tip'), text = !u || this.lobby.flying ? '' : u.gun ? u.gun.def.name : u.bomb && !home ? `${THROWABLES[u.bomb].name}: click to add, right click to put back` : u.person >= 0 ? `Play as ${SKINS[this.lobby.stand[u.person].char.skin]}` : u.go ? 'Deploy' : u.dog ? 'Good dog' : '';
    if (t.textContent !== text) t.textContent = text; t.style.opacity = text ? 1 : 0; if (text) t.style.transform = `translate(${clamp((this.lobby.mouse.x * 0.5 + 0.5) * W + 16, 8, W - 300)}px,${(0.5 - this.lobby.mouse.y * 0.5) * H + 18}px)`;
  }
  summary() {
    const s = this.save, names = s.all ? ['All 12 guns'] : null; $('#kit').replaceChildren(...(names ? [el('span', {}, names[0])] : [...s.guns, s.knife].map((id) => el('span', {}, el('img', { src: this.url[id], alt: '' }), this.def(id).name)))); $('#plan').textContent = `${LEVELS[s.level].label}, ${s.mood ? MOODS[s.mood].label.toLowerCase() : 'weather moves on'}`;
  }
  def(id) { return this.guns.find((g) => g.def.id === id).def; }

  draw() {
    const open = this.view !== 'home'; $('#panel').hidden = !open; $('#lobby').classList.toggle('open', open); if (!open) return;
    const [title, body] = { guns: () => (this.gun ? this.gunPage() : this.gunList()), squad: () => this.squadPage(), bombs: () => this.bombPage(), map: () => this.mapPage(), radio: () => ['Settings', this.settings()], board: () => this.boardPage() }[this.view](); $('#title').textContent = title; $('#body').replaceChildren(...body); $('#back').textContent = this.gun ? 'Back to the wall' : 'Back to camp';
  }
  choice(name, list, now, set) { return el('div.choices', { role: 'radiogroup', 'aria-label': name }, ...list.map(([v, label, text]) => el('label.choice', {}, el('input', { type: 'radio', name, checked: v === now, onchange: () => set(v) }), el('span', {}, el('b', {}, label), text ? el('small', {}, text) : null)))); }

  gunList() {
    const s = this.save; return ['Guns', [
      el('p', {}, s.all ? 'You carry every gun on the wall, and one knife.' : 'You carry three guns and a knife. Click one on the wall to look at it.'),
      el('div.slots', {}, ...[...(s.all ? [] : s.guns), s.knife].map((id, i) => [id, s.all ? 3 : i]).map(([id, i]) => el('button.gunslot', { onclick: () => { this.slot = i; this.lobby.pickId(id); } }, el('small', {}, SLOTS[i]), el('img', { src: this.url[id], alt: '' }), el('b', {}, this.def(id).name)))),
      el('label.check', {}, el('input', { type: 'checkbox', checked: s.all, onchange: (e) => { s.all = e.target.checked; this.changed(); this.draw(); } }), 'Carry all 12 guns'),
    ].filter(Boolean)];
  }
  gunPage() {
    if (this.gun.melee) {
      const D = this.gun, s = this.save, mine = s.knife === D.id; return [D.name, [el('p', {}, 'Two cuts bring most enemies down. From behind, or when they have no idea you are there, one is enough, and nobody hears it.'), el('p', {}, 'All seven cut the same. Take the one you like.'), el('div.row', {}, mine ? el('button', { disabled: true }, 'Your knife') : el('button.primary', { onclick: () => { s.knife = D.id; this.changed(); this.lobby.audio.play('weapon_swap', { vol: 0.6 }); this.draw(); } }, 'Carry this knife')), el('div.row', {}, el('button', { onclick: () => this.step(-1) }, 'Previous'), el('button', { onclick: () => this.step(1) }, 'Next')), el('p.hint', {}, 'Drag the knife to turn it.')]];
    }
    const opt = options(this.gun.id), on = Object.keys(this.save.fit[this.gun.id] || {}).length, tabs = el('div.tabs', {}, ...[['gun', 'The gun'], ['parts', on ? `Attachments (${on})` : 'Attachments']].map(([k, t]) => el(this.tab === k ? 'button.on' : 'button', { 'aria-pressed': String(this.tab === k), onclick: () => { this.tab = k; this.draw(); } }, t))), turn = [el('div.row', {}, el('button', { onclick: () => this.step(-1) }, 'Previous'), el('button', { onclick: () => this.step(1) }, 'Next')), el('p.hint', {}, 'Drag the gun to turn it.')];
    if (this.tab === 'parts') return [this.gun.name, [tabs, ...(Object.keys(opt).length ? Object.entries(opt).flatMap(([slot, list]) => [el('h3', {}, SLOT_NAMES[slot]), el('div.choices', {}, ...list.map((k) => this.part(slot, k)))]) : [el('p', {}, 'Nothing fits this one. It is good enough as it is.')]), ...turn]];
    const D = this.def(this.gun.id), s = this.save, side = SIDEARMS.includes(D.id), at = s.guns.indexOf(D.id), dmg = D.dmg * (D.pellets || 1), bar = (label, value, k) => el('div.stat', {}, el('span', {}, label), el('b', {}, String(value)), el('i', { style: `--k:${clamp01(k).toFixed(3)}` }));
    const take = (i) => { const j = s.guns.indexOf(D.id); if (j >= 0) s.guns[j] = s.guns[i]; s.guns[i] = D.id; this.changed(); this.lobby.audio.play('mag_in'); this.draw(); }, button = (i) => (at === i ? el('button', { disabled: true }, `Your ${SLOTS[i].toLowerCase()}`) : el('button.primary', { onclick: () => take(i) }, `Carry as ${SLOTS[i].toLowerCase()}`));
    return [D.name, [tabs, el('p', {}, D.cls), el('div.stats', {}, D.projectile ? bar('Damage', 'Explosive', 1) : bar('Damage', D.pellets ? `${D.pellets} × ${D.dmg}` : D.dmg, (dmg / 190) ** 0.6), bar('Shots a minute', D.rpm, D.rpm / 850), bar('Magazine', D.mag, (D.mag / 100) ** 0.55), bar('Spare rounds', D.spare ?? 'No limit', D.spare ? (D.spare / 200) ** 0.6 : 1), bar('Heard from', `${D.noise || 45} m`, (D.noise || 45) / 60), bar('Full damage to', D.projectile ? 'Any range' : D.falloff ? `${D.falloff} m` : '25 m', (D.falloff || 25) / 25), bar('Steadiness', ['Wild', 'Jumpy', 'Firm', 'Steady'][clamp(Math.floor((1 - D.recoil.up / 14) * 4), 0, 3)], 1 - D.recoil.up / 15)),
      s.all ? el('p', {}, 'You carry all 12, this one included.') : el('div.row', {}, ...(side ? [button(2)] : [button(0), button(1)])), ...turn]];
  }
  /** One attachment: click to put it on, click again to take it off. */
  part(slot, k) {
    const A = ATTACHMENTS[k], id = this.gun.id, F = this.save.fit, on = F[id]?.[slot] === k;
    return el('label.choice.part', {}, el('input', { type: 'checkbox', checked: on, onchange: () => { const f = { ...F[id] }; if (on) delete f[slot]; else f[slot] = k; if (Object.keys(f).length) F[id] = f; else delete F[id]; this.changed(); this.lobby.audio.play(on ? 'latch' : 'mag_in'); this.draw(); } }), el('span', {}, el('b', {}, A.name), el('small.good', {}, A.good), el('small.bad', {}, A.bad)));
  }
  squadPage() { return ['Your soldier', [el('h3', {}, 'Vest'), this.choice('Vest', Object.entries(VESTS).map(([k, v]) => [k, v.label, v.text]), this.save.vest, (v) => { this.save.vest = v; this.changed(); this.lobby.audio.play('weapon_swap', { vol: 0.6 }); }), el('p.hint', {}, 'Plates soak up most of a hit, except to the head. Press X to slide in a new one; you carry three spares.'), el('h3', {}, 'Soldier'), el('p', {}, 'Looks only. Click a soldier by the fire, or choose here.'), this.choice('Soldier', SKINS.map((n, i) => [i, n]), this.save.skin, (v) => this.lobby.chooseSkin(v))]]; }
  bombPage() {
    const b = this.save.bag, n = Object.values(b).reduce((x, y) => x + y, 0); return ['Throwables', [el('p', {}, `You carry ${n} of ${BAG}. Supply crates in the depot refill them.`), ...Object.entries(THROWABLES).map(([k, T]) => el('div.bomb', {}, el('img', { src: this.icons[k], alt: '' }), el('span', {}, el('b', {}, T.name), el('small', {}, BOMB_TEXT[k])), el('div.count', {}, el('button', { 'aria-label': `One ${T.name} less`, disabled: !b[k], onclick: () => this.bomb(k, -1) }, '−'), el('b', {}, String(b[k])), el('button', { 'aria-label': `One ${T.name} more`, disabled: b[k] >= MOST || n >= BAG, onclick: () => this.bomb(k, 1) }, '+')))), n >= BAG ? el('p.hint', {}, 'Your bag is full. Put something back to take more of another.') : null].filter(Boolean)];
  }
  bomb(k, d) { const b = this.save.bag, n = Object.values(b).reduce((x, y) => x + y, 0); if ((d > 0 && (n >= BAG || b[k] >= MOST)) || (d < 0 && !b[k])) { this.lobby.audio.play('dry_fire', { vol: 0.6 }); return; } b[k] += d; this.lobby.showBag(); this.lobby.audio.play(d > 0 ? 'pickup' : 'latch', { vol: 0.6 }); this.changed(); this.draw(); }
  mapPage() {
    const s = this.save; return ['Mission', [el('p', {}, 'Hold the depot. Each wave comes through two of the red gates. You start at the white pin. Ammo is limited: one supply crate at a time is open, marked on your map.'), el('h3', {}, 'Time and weather'), this.choice('Time and weather', [['', 'Moves on', 'Changes every second wave'], ...ORDER.map((k) => [k, MOODS[k].label])], s.mood || '', (v) => { s.mood = v || null; this.lobby.mood.go(v || ORDER[0], 2.2); this.changed(); }), el('h3', {}, 'Difficulty'), this.choice('Difficulty', Object.entries(LEVELS).map(([k, l]) => [k, l.label, l.text]), s.level, (v) => { s.level = v; this.changed(); })]];
  }
  boardPage() {
    const R = this.save.records, row = (a, b) => el('div.fact', {}, el('span', {}, a), el('b', {}, String(b))); return ['Records', R.runs ? [row('Best wave', R.wave), row('Kills in that run', R.kills), row('Runs', R.runs), row('Kills in total', R.allKills), row('Shots that hit', R.shots ? `${Math.round((R.hits / R.shots) * 100)}%` : '–')] : [el('p', {}, 'Nothing here yet. Your best run is written on the board when you come back.')]];
  }
  /** Also shown while paused, so it builds fresh elements each time. */
  settings() {
    const S = this.save.set, slide = (k, label, min, max, show) => { const out = el('b', {}, show(S[k])); return el('label.slide', {}, el('span', {}, label), out, el('input', { type: 'range', min, max, step: 0.05, value: S[k], oninput: (e) => { S[k] = +e.target.value; out.textContent = show(S[k]); this.changed(); } })); }, pc = (v) => `${Math.round(v * 100)}%`;
    const tip = el('small', {}, act_tip(this.act.input)); addEventListener('pad', () => (tip.textContent = act_tip(this.act.input)), { once: false }); return [el('h3', {}, 'Controls'), padSwitch(this.act.input), tip, slide('volume', 'Sound', 0, 1, pc), slide('ambience', 'Background sound', 0, 1, pc), slide('mouse', 'Pointer speed', 0.3, 2.5, (v) => `${v.toFixed(2)}×`), slide('shake', 'Screen shake', 0, 1, pc), el('label.check', {}, el('input', { type: 'checkbox', checked: S.numbers, onchange: (e) => { S.numbers = e.target.checked; this.changed(); } }), 'Show damage numbers'), el('h3', {}, 'Sharpness'), this.choice('Sharpness', [['auto', 'Automatic', 'Lowers itself if the game runs slow'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], S.quality, (v) => { S.quality = v; this.changed(); }), el('button', { onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }, 'Full screen on or off'), el('small', {}, 'Knives: Low Poly Knife Collection by BUttERflY_Bee, CC BY 4.0')];
  }

  pause(on) { $('#pause').hidden = !on; if (on) { $('#pause-set').replaceChildren(...this.settings()); $('#resume').focus({ preventScroll: true }); } }
  /** End of a run. `best` is true when it beat the record. */
  over(run) {
    $('#over').hidden = !run; if (!run) return; $('#over-title').textContent = run.best ? 'New best run' : 'You are down'; const m = Math.floor(run.time / 60), s = Math.floor(run.time % 60), row = (a, b) => el('div.fact', {}, el('span', {}, a), el('b', {}, String(b)));
    $('#over-facts').replaceChildren(row('Wave reached', run.wave), row('Kills', run.kills), row('Hits to the head', run.heads), row('Shots that hit', run.shots ? `${Math.round((run.hits / run.shots) * 100)}%` : '–'), row('Time', `${m}:${String(s).padStart(2, '0')}`), row('Best wave so far', this.save.records.wave)); $('#over-again').focus({ preventScroll: true });
  }
}
