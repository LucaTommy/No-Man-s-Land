import { V, clamp } from './math.js';

// Playing on a touchpad. Holding a click while you move one finger is hard, so here the crosshair holds on to whoever you point near, shoots
// by itself with most guns, and looks where you walk when your finger rests. Space shoots when you want to.

export const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
/** What replaces the mouse rows in the lists of keys. */
export const PAD_KEYS = [['One finger', 'Aim. Point near an enemy: the crosshair holds on and shoots by itself'], ['Space', 'Shoot yourself. Sniper rifles, rockets, cannons and bombs always need it'], [MAC ? 'Two-finger click' : 'Two-finger tap', 'Sights up and down by hand'], ['Two fingers, or pinch', 'Camera closer or further'], ['C', 'Crouch'], ['P', 'Back to mouse controls']];
export const PAD_TIP = MAC ? 'For lighter clicks: System Settings, Trackpad, turn on Tap to click.' : 'If the pointer stops while you walk: Windows Settings, Bluetooth & devices, Touchpad, Taps, set the sensitivity to Most sensitive.';
/** The list of keys for the way you play now. */
export const keyList = (rows, pad) => (pad ? [...PAD_KEYS, ...rows.filter(([k]) => !/^Mouse|^Wheel|^P$/.test(k) && k !== 'C or Space').map(([k, d]) => [k, d.replace('left button', 'Space').replace('right button', 'F').replace('right click cancels', 'two-finger tap cancels').replace(', right click to cancel', ', two-finger tap to cancel')])] : rows);

/** Two buttons, mouse or touchpad. Every page that has one stays in step. */
export function padSwitch(input) {
  const d = document.createElement('div'); d.className = 'padswitch'; d.setAttribute('role', 'radiogroup'); d.setAttribute('aria-label', 'Controls'); const b = [['Mouse', false], ['Touchpad', true]].map(([t, v]) => { const o = document.createElement('button'); o.type = 'button'; o.textContent = t; o.setAttribute('role', 'radio'); o.onclick = () => input.setPad(v); o.v = v; return o; });
  const show = () => b.forEach((o) => { o.setAttribute('aria-checked', String(o.v === input.pad)); o.classList.toggle('on', o.v === input.pad); }); const a = document.createElement('button'); a.type = 'button'; a.className = 'auto'; a.setAttribute('role', 'switch'); a.onclick = () => input.setAuto(!input.auto); const mine = show, all = () => { mine(); a.hidden = !input.pad; a.textContent = `Auto-fire ${input.auto ? 'on' : 'off'}`; a.setAttribute('aria-checked', String(input.auto)); }; d.append(...b, a); addEventListener('pad', all); addEventListener('auto', all); all(); return d;
}

/**
 * How much the crosshair helps with what you hold. seek: how close to somebody you must point, in pixels of a 810 high screen. pull: how
 * firmly it follows them. settle: seconds on them before it shoots by itself. far: not further than this. No settle: you shoot yourself.
 * Easy guns get a lot of help, the ones that kill with one shot hardly any.
 */
const GRIPS = { knife: { seek: 170, pull: 12 }, smg: { seek: 175, pull: 12, settle: 0.24, far: 26 }, pistol: { seek: 150, pull: 10, settle: 0.28, far: 20 }, shotgun: { seek: 150, pull: 9, settle: 0.3, far: 13 }, rifle: { seek: 130, pull: 8, settle: 0.36, far: 40 }, heavy: { seek: 120, pull: 5.5, settle: 0.46, far: 45 }, scope: { seek: 60, pull: 3.5 }, rocket: { seek: 80, pull: 4.5 }, cannon: { seek: 95, pull: 5 }, mounted: { seek: 140, pull: 6, settle: 0.4, far: 65 }, plane: { seek: 170, pull: 7, settle: 0.3, far: 150 } };
/** Which of them a gun gets. */
export const gripOf = (D) => GRIPS[D.melee ? 'knife' : D.projectile || D.rocket ? 'rocket' : D.scope ? 'scope' : D.bipod || D.heavy || /machine gun/i.test(D.cls || '') && !/sub/i.test(D.cls) ? 'heavy' : /submachine|SMG/i.test(D.cls || '') ? 'smg' : D.pellets ? 'shotgun' : /pistol|revolver/i.test(D.cls || '') ? 'pistol' : 'rifle']; export const GRIP = GRIPS;

/**
 * Moves the crosshair for you, and shoots once it has been on somebody for long enough. `list`: [who, where] of every enemy that may be
 * picked, `clear(who)`: can you see them. It never takes the head, needs its time for everyone anew, and lets go when you pull away: good
 * hands on a mouse are faster than this, so nobody gains anything by switching it on with a mouse.
 */
export class Guide {
  constructor() { this.foe = null; this.t = this.lock = this.off = 0; this.idle = 9; this.shoot = false; this.v = V(); addEventListener('pad', () => { this.off = 2.5; }); }
  at(p, cam, W, H) { const v = this.v.copy(p).project(cam); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H, Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.92 && v.z < 1]; }
  update(dt, input, cam, W, H, from, list, clear, reach, walk, grip = GRIPS.rifle, busy = false) {
    const still = input.moved < 0.5, k = H / 810, was = this.foe; this.idle = still ? this.idle + dt : 0; this.off -= dt; this.shoot = false; if (input.moved > 34) { this.foe = null; this.off = Math.max(this.off, 0.2); } if (this.off > 0) { this.lock = 0; return; }
    const rest = this.idle > 0.1, seek = grip.seek * (rest || input.fire ? 1 : 0.6); let hit = list.find(([e]) => e === this.foe);
    if ((this.t -= dt) < 0 || !hit) {
      this.t = 0.1; let best = null, bs = 1e9; for (const o of list) { const [e, p] = o, d = Math.hypot(p.x - from.x, p.z - from.z); if (d > reach) continue; const [x, y, on] = this.at(p, cam, W, H); if (!on) continue; const px = Math.hypot(x - input.x, y - input.y) / k; if (px > seek) continue; const s = px + d * 2 - (e === this.foe ? 60 : 0); if (s < bs && clear(e)) { bs = s; best = o; } }
      if (best) this.lost = 0; else if (hit && (this.lost = (this.lost || 0) + 0.1) < 0.45) best = hit; hit = best; this.foe = best?.[0] || null;             // a post or a friend in between for a moment: hold on
    }
    if (this.foe !== was) this.lock = 0; const pull = (x, y, r) => { const q = 1 - Math.exp(-r * dt); input.x = clamp(input.x + (x - input.x) * q, 2, W - 2); input.y = clamp(input.y + (y - input.y) * q, 2, H - 2); };
    if (hit) {
      const [x, y] = this.at(hit[1], cam, W, H), px = Math.hypot(x - input.x, y - input.y) / k; pull(x, y, grip.pull * (still ? 1 : input.moved < 9 ? 0.45 : 0.1)); const d = Math.hypot(hit[1].x - from.x, hit[1].z - from.z), on = px < 30 && !this.lost && grip.settle && d < grip.far && !busy && input.auto;
      this.lock = clamp(this.lock + (on ? dt / grip.settle : -dt * 1.6), 0, 1); this.long = this.lock >= 1 ? (this.long || 0) + dt : 0; this.shoot = this.lock >= 1 && (d < 16 || this.long % 0.62 < 0.4);                  // further away it shoots in bursts, like you would
    } else { this.lock = 0; if (walk && this.idle > 0.7) { const [x, y] = this.at(from, cam, W, H), l = Math.hypot(...walk) || 1; pull(x + (walk[0] / l) * 230 * k, y - (walk[1] / l) * 190 * k, 3.5); } }
  }
}

/** The keys in groups with a heading; one is open at a time, so nobody has to read all of them. `groups`: [[name, [[key, what]]]]. */
export function keyGroups(box, groups, pad) {
  const add = (tag, text) => { const d = document.createElement(tag); d.textContent = text; return d; }, all = pad ? [['Touchpad', PAD_KEYS], ...groups.map(([n, l]) => [n, keyList(l, true).slice(PAD_KEYS.length)])] : groups, was = box.group || all[0][0];
  box.replaceChildren(...all.map(([name, list]) => { const d = document.createElement('details'), g = document.createElement('div'); d.append(add('summary', name), g); g.append(...list.flatMap(([k, t]) => [add('b', k), add('span', t)])); d.open = name === was; d.ontoggle = () => { if (d.open) { box.group = name; for (const o of box.children) if (o !== d) o.open = false; } }; return d; }));
}
