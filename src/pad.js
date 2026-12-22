import { V, clamp, lerp, smooth } from './math.js';
import { prefs } from './prefs.js';

// Playing on a touchpad. A laptop ignores the touchpad while you press letters, so nobody can walk and aim with it at the same time. Here
// they never have to: the left hand walks, picks who to aim at (Q) and shoots (Space); the crosshair stays on that enemy, or on the place you
// last pointed at. The finger is for precise work when the hand is still, and the arrow keys do what the finger does.
//   Feel    from the movement of a finger to the movement of the crosshair, and scrolling
//   Guide   who the crosshair holds on to, when it shoots by itself, where it rests
//   Sense   notices a touchpad, for the offer        Proof   notices a mouse, for fairness
//   Coach   one hint at the moment you need it       Offer   the question whether you want these controls

/** The numbers to tune. */
export const TUNE = {
  slow: 0.8, quick: 2.1, from: 0.15, to: 1.5,     // how far the crosshair goes for a slow and a quick finger, and which speeds those are (points a millisecond)
  top: 3,                                       // never faster than this many screens a second: a good mouse is
  still: 2.2,                                   // a resting finger trembles: less than this many points is nothing
  hold: 3,                                      // seconds the aim stays on a place while you walk, before it looks ahead
  let: 75,                                      // pull this far (of a screen 810 high) and the enemy is let go
  flick: 45,                                    // a flick at least this long goes to the next enemy that way
  haste: 1500,                                  // how fast the crosshair moves by itself, at most
  little: { seek: 0.55, pull: 0.6, settle: 1.5 },     // "Aim help: a little"
};
export const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const TAP2 = MAC ? 'Two-finger click' : 'Two-finger tap';
/** What replaces the mouse rows in the lists of keys. */
export const PAD_KEYS = [['One finger', 'Aim. Rest near an enemy: the crosshair stays on them and shoots by itself'], ['Q', 'Aim at the nearest enemy, again for the next one. Works while you walk'], ['Space', 'Shoot. Sniper rifles, rockets, cannons and bombs always need it'], ['Arrow keys', 'Aim without the touchpad: tap towards an enemy, or hold to move the crosshair'], ['Flick', 'Go to the next enemy that way. Pull away slowly to let go'], [TAP2, 'Sights up and down by hand'], ['Two fingers', 'Camera closer or further'], ['P', 'Back to mouse controls']];
export const PAD_TIP = MAC ? 'For lighter clicks: System Settings, Trackpad, turn on Tap to click.' : 'If the pointer stops while you walk: Windows Settings, Bluetooth & devices, Touchpad, Taps, set the sensitivity to Most sensitive.';
// Rows that read differently on a touchpad: by what they said. null: the row is not needed.
const ROWS = { 'Crouch; hides you in wheat and corn': ['C'], 'Over a low wall or fence': ['Run'], 'Change weapon': ['1 2 3'], 'Hold to aim a throw, let go to throw': ['G', 'Aim a throw, Space throws it, G again puts it away'], 'Aim and throw, right click to cancel': ['G', 'Aim a throw, Space throws it, G again puts it away'], 'Forward, back and steer; Space stops': ['W, S, A, D', 'Forward, back and steer'], 'Fly with A and D instead: the mouse only aims': ['A, D', 'Turn. Or point somewhere: it flies there'], 'Heavy weapon or bombs': ['F, G'], Dive: ['C'], 'Big map: click for a marker, click a flag to send your squad there': ['M'] };
/** The list of keys for the way you play now. */
export const keyList = (rows, pad) => (pad ? [...PAD_KEYS, ...rows.flatMap(([k, d]) => { const r = ROWS[d]; if (r) return [[r[0], r[1] || d]]; return /^Mouse|^Wheel|^P$/.test(k) ? [] : [[k.replace('Left button', 'Space').replace('Right button', 'F'), d]]; })] : rows);
/** What to know about a vehicle, shorter than for the mouse. null: the usual words will do. */
export const padRide = ({ K, coax, mortar }) => (K.chute || K.still || K.rails ? null : K.orbit ? 'Point and hold Space to fire. 1, 2 and 3 are the guns. F: she circles where you point. G: the whole battlefield. K: thermal sight'
  : K.heli ? 'W, A, S and D fly it, and it turns to whoever you hold. Space: gun, F: rockets or missiles. C flies low, V throws flares, L lands it' : K.air ? 'A and D turn it, or point where it should fly. It follows whoever you hold. Space: guns, F: heavy weapon, G: bomb. C dives, V throws flares'
  : K.boat ? 'W ahead, S astern, A and D the rudder. Space: the guns, where you point. F: torpedo or missile. G: target view or mortar' : K.aa ? 'W drives, A and D turn. Rest near a helicopter or a jet: the guns aim ahead of it. Space fires' : coax?.D.guided ? 'W drives forward, A and D turn. The turret stays on whoever you hold. Space: the 40 mm gun. F: a guided missile. It swims: drive straight into the sea. G: smoke' : K.tank ? 'W drives forward, A and D turn. The turret stays on whoever you hold. Space: cannon. The machine gun shoots at people by itself, F fires it by hand. G: smoke, V: flares' + (mortar ? '. Stand still and press H for the mortar' : '') : null);

/**
 * How much the crosshair helps with what you hold. seek: how close to somebody you must point, in pixels of a 810 high screen. pull: how
 * firmly it follows them. settle: seconds on them before it shoots by itself. far: not further than this. No settle: you shoot yourself.
 * Easy guns get a lot of help, the ones that kill with one shot less.
 */
const GRIPS = { knife: { seek: 170, pull: 12 }, smg: { seek: 175, pull: 12, settle: 0.24, far: 26 }, pistol: { seek: 150, pull: 10, settle: 0.28, far: 20 }, shotgun: { seek: 150, pull: 9, settle: 0.3, far: 13 }, rifle: { seek: 130, pull: 8, settle: 0.36, far: 40 }, heavy: { seek: 120, pull: 4.5, settle: 0.46, far: 45 }, scope: { seek: 85, pull: 5 }, rocket: { seek: 95, pull: 5.5 }, cannon: { seek: 110, pull: 6 }, coax: { seek: 110, pull: 6, settle: 0.45, far: 70 }, mounted: { seek: 140, pull: 7, settle: 0.4, far: 65 }, plane: { seek: 170, pull: 6, settle: 0.45, far: 100 }, gunship: { seek: 60, pull: 4 } };
/** Which of them a gun gets. */
export const gripOf = (D) => GRIPS[D.melee ? 'knife' : D.projectile || D.rocket ? 'rocket' : D.scope ? 'scope' : D.bipod || D.heavy || /machine gun/i.test(D.cls || '') && !/sub/i.test(D.cls) ? 'heavy' : /submachine|SMG/i.test(D.cls || '') ? 'smg' : D.pellets ? 'shotgun' : /pistol|revolver/i.test(D.cls || '') ? 'pistol' : 'rifle']; export const GRIP = GRIPS;

/** What a finger does to the crosshair. Slow is precise, quick goes far, a trembling finger does nothing, and putting it down again never jumps. */
export class Feel {
  constructor() { this.last = this.st = -1e9; this.v = this.x = this.y = 0; this.free = false; this.run = 300; this.peak = this.sum = this.way = this.was = 0; this.dead = false; }
  move(dx, dy, t, H) {
    const gap = t - this.last, fresh = gap > 110, k = H / 810; this.last = t; if (fresh) { this.v = this.x = this.y = 0; this.free = false; }
    let l = Math.hypot(dx, dy); const most = fresh ? 30 : 400; if (l > most) { dx *= most / l; dy *= most / l; l = most; }
    if (!this.free) { this.x += dx; this.y += dy; if (Math.hypot(this.x, this.y) < TUNE.still) return [0, 0]; this.free = true; dx = this.x; dy = this.y; }
    this.v += (l / clamp(gap, 4, 40) - this.v) * 0.4; let g = lerp(TUNE.slow, TUNE.quick, smooth((this.v - TUNE.from) / (TUNE.to - TUNE.from))) * prefs.touch * k;
    const cap = H * TUNE.top, n = Math.hypot(dx, dy) * g; this.run = Math.min(cap * 0.12, this.run + (Math.min(gap, 500) / 1000) * cap); if (n > this.run) g *= this.run / n; this.run -= Math.min(n, this.run); return [dx * g, dy * g];
  }
  /** Two fingers: the camera follows them and stops with them. What rolls on after the fingers have left is ignored. */
  scroll(y, t) {
    const a = Math.abs(y), way = Math.sign(y); if (t - this.st > 200 || way !== this.way) { this.sum = this.peak = 0; this.dead = false; this.way = way; }
    this.st = t; if (this.dead && a > this.was * 1.7 && a > 10) { this.dead = false; this.peak = 0; } this.was = a; this.peak = Math.max(this.peak, a); if (a < this.peak * 0.45) this.dead = true; this.sum += a; return this.dead || this.sum < 14 ? 0 : clamp(y * 0.0009, -0.05, 0.05);
  }
}

/** A wheel that clicks, or two fingers? A wheel goes in whole steps, up and down only. */
export const notch = (e) => !e.ctrlKey && !e.deltaX && (e.deltaMode === 1 ? e.deltaY !== 0 && Number.isInteger(e.deltaY) : e.deltaMode === 0 && Math.abs(e.deltaY) >= 60 && e.wheelDeltaY % 120 === 0);

/**
 * The help is not for people with a mouse. A page cannot ask which one you have, but a mouse gives itself away: a wheel that clicks, side
 * buttons, a button held on long ways while walking, or a movement that never stops, where a finger runs out of touchpad. It takes several of
 * those within a minute, two fingers scrolling speak against it, and whoever turns the controls on again gets more patience.
 */
export class Proof {
  constructor(input) { this.i = input; this.n = this.t = this.kicks = this.drag = this.path = this.long = 0; this.last = this.soft = this.click = -1e9; }
  add(n) { const I = this.i; if (!I.pad || !I.active) return; const t = performance.now() / 1000; this.n = Math.max(-1, this.n - Math.max(0, t - this.t) / 25) + n; this.t = t; if (this.n > 2.5 + Math.min(3, this.kicks * 1.5)) { this.n = 0; this.kicks++; I.setPad(false); dispatchEvent(new Event('amouse')); } }
  wheel(e) { const t = e.timeStamp; if (!notch(e)) { this.soft = t; this.add(-0.15); } else if (t - this.soft > 1500 && t - this.click > 250) { this.click = t; this.add(1); } }
  move(e, walking) {
    const l = Math.abs(e.movementX) + Math.abs(e.movementY), t = e.timeStamp; if (e.buttons & 1 && walking) { if ((this.drag += l) > 900) { this.drag = 0; this.add(1); } } else this.drag = 0;
    if (t - this.last > 90) { this.path = 0; this.long = t; } this.last = t; if ((this.path += l) > 6000 && t - this.long > 7000) { this.path = 0; this.long = t; this.add(1); }
  }
}

/** Is this a touchpad? Fine scrolling and pinching say so; so does a laptop whose pointer always stops while letters are pressed. */
export class Sense {
  constructor(input) {
    this.n = 0; this.i = input; this.down = new Set(); this.t0 = this.quiet = 0; this.laptop = false; const add = (n) => { if (input.pad || this.said) return; if ((this.n += n) >= 8) { this.said = true; dispatchEvent(new Event('maybepad')); } };
    addEventListener('wheel', (e) => { if (e.deltaMode === 0 && !notch(e) && ((e.ctrlKey && !this.down.has('ControlLeft')) || (e.deltaX && e.deltaY) || Math.abs(e.deltaY) < 12)) add(1); }, { passive: true });
    navigator.getBattery?.().then((b) => { this.laptop = !(b.charging && b.level === 1 && !b.chargingTime); }).catch(() => {});
    addEventListener('keydown', (e) => { if (!this.down.size) { this.t0 = e.timeStamp; this.moved = false; } this.down.add(e.code); }); addEventListener('blur', () => this.down.clear());
    addEventListener('keyup', (e) => { this.down.delete(e.code); if (!this.down.size && !this.moved && e.timeStamp - this.t0 > 1500) this.quiet = e.timeStamp; });
    addEventListener('mousemove', (e) => { if (this.down.size) this.moved = true; else if (this.quiet && this.laptop) { if (e.timeStamp - this.quiet < 450) add(1.6); this.quiet = 0; } });
  }
}

/**
 * Moves the crosshair for you, and shoots once it has been on somebody for long enough. It never takes the head, needs its time for everyone
 * anew and never helps with anybody you cannot see: good hands on a mouse are faster than this, so nobody gains anything by switching it on
 * with a mouse. update(dt, input, camera, W, H, o), o:
 *   from, list: [[who, where]], clear(who), reach: whom it may pick. grip: see GRIPS. busy: do not shoot now.
 *   ground: the place under the crosshair, which it keeps while you walk; hold: for how long. walk: [x, y] on the screen, where you are going.
 *   ride: you sit in something that moves.
 *   run: both hands are busy running. nose: a plane, where its guns point.
 */
export class Guide {
  constructor() { this.v = V(); this.seen = new Map(); this.now = 0; this.reset(); addEventListener('pad', () => { this.reset(); this.off = 0.6; }); }
  reset() { this.foe = this.anchor = this.S = this.ban = null; this.lock = this.on = this.lost = this.off = this.t = this.fast = this.keep = this.gap = this.tx = this.ty = this.wait = this.same = 0; this.idle = 9; this.shoot = this.raise = false; }
  at(p) { const { cam, W, H } = this, v = this.v.copy(p).project(cam); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H, Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.92 && v.z < 1]; }
  far(p) { return Math.hypot(p.x - this.o.from.x, p.z - this.o.from.z); }
  take(o, how) { this.foe = o[0]; this.lock = this.on = this.lost = this.tx = this.ty = this.off = 0; this.fast = 0.45; this.how = how; this.seen.set(o[0], this.now); (this.spot ||= V()).copy(o[1]); }
  drop(t) { this.ban = this.foe; this.banT = 0.9; this.foe = this.anchor = null; this.lock = this.on = this.tx = this.ty = 0; this.off = t; }
  /** Everybody on the screen who may be picked: [entry, x, y, metres]. */
  all() { const L = []; for (const o of this.o.list) { const d = this.far(o[1]); if (d > this.o.reach) continue; const [x, y, on] = this.at(o[1]); if (on) L.push([o, x, y, d]); } return L; }
  first(L) { L.sort((a, b) => a.s - b.s); for (const q of L) if (this.o.clear(q[0][0])) return q[0]; return null; }
  /** Q: whoever is closest to you, then the next one. */
  next(input, k) {
    const L = this.all().filter((q) => q[0][0] !== this.foe), old = (q) => this.now - (this.seen.get(q[0][0]) ?? -9) < 2.5; for (const q of L) q.s = q[3] * 8 + (Math.hypot(q[1] - input.x, q[2] - input.y) / k) * 0.35 + (this.foe && old(q) ? 1e4 : 0); const o = this.first(L); if (o) this.take(o, 'key'); return !!o;
  }
  /** The next enemy in a direction on the screen. */
  toward(dx, dy, input, k) { let [x, y] = [input.x, input.y]; if (this.foe) [x, y] = this.at(this.spot); const L = this.all().filter((q) => { const ax = (q[1] - x) / k, ay = (q[2] - y) / k, l = Math.hypot(ax, ay), c = (ax * dx + ay * dy) / (l || 1); q.s = l * (3 - 2 * c); return q[0][0] !== this.foe && l > 18 && l < 760 && c > 0.72; }), o = this.first(L); if (o) this.take(o, 'flick'); return !!o; }
  /** The arrow keys: a tap goes to an enemy that way, holding moves the crosshair, slowly at first. */
  arrows(dt, input, k) {
    if (input.busy) return; const c = input.arrow; input.arrow = null; if (c && input.arrows.size < 2) this.wait = this.toward(...{ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[c], input, k) ? 0.3 : 0; if (!((this.wait -= dt) > 0)) input.glide(dt);
  }
  update(dt, input, cam, W, H, o) {
    this.o = o; this.grip = o.grip; this.cam = cam; this.W = W; this.H = H; const k = H / 810, L = prefs.help === 'little' ? TUNE.little : null, G = L ? { ...o.grip, seek: o.grip.seek * L.seek, pull: o.grip.pull * L.pull, settle: o.grip.settle && o.grip.settle * L.settle } : o.grip; this.now += dt; this.shoot = this.raise = false; this.arrows(dt, input, k);
    const mx = input.dx / k, my = input.dy / k, m = Math.hypot(mx, my), still = m < 0.4; this.idle = still ? this.idle + dt : 0; this.off -= dt; this.fast -= dt; if ((this.banT -= dt) < 0) this.ban = null; if (this.now - (this.swept || 0) > 5) { this.swept = this.now; for (const [e, t] of this.seen) if (this.now - t > 5) this.seen.delete(e); }
    if (input.hit('KeyQ')) { input.pressed.delete('KeyQ'); this.next(input, k); } if (o.run && this.foe) this.drop(0);
    // One stroke of the finger: a flick picks the next enemy that way, a slow pull lets go.
    if (!still) { if (this.gap > 0.07 || !this.S) this.S = { x: 0, y: 0, path: 0, t: 0 }; const S = this.S; S.x += mx; S.y += my; S.path += m; S.t += dt; this.gap = 0; this.tx += mx; this.ty += my; } else this.gap += dt;
    const S = this.S, quick = !!S && S.t < 0.24; if (S && this.gap > 0.045) { this.S = null; const l = Math.hypot(S.x, S.y); if (this.foe && this.fast <= 0 && quick && l > TUNE.flick && l > S.path * 0.8 && !this.toward(S.x / l, S.y / l, input, k)) this.drop(0.45); }
    const tug = Math.hypot(this.tx, this.ty); if (tug) { const q = Math.max(0, tug - 130 * dt) / tug; this.tx *= q; this.ty *= q; } if (this.foe && tug > TUNE.let && (!this.S || !quick)) this.drop(0.35);
    this.pick(dt, input, G, k, still, m / dt); const slip = this.S && quick ? 0.06 : still ? 1 : 0.4;
    if (this.foe) {
      const e = this.foe, [x, y] = this.at(this.spot), px = Math.hypot(x - input.x, y - input.y) / k, d = this.far(this.spot), D = this.drift; if (o.ride && D?.e === e && this.fast <= 0) { const l = Math.hypot(x - D.x, y - D.y) || 1, q = (0.85 * Math.min(l, TUNE.haste * k * dt)) / l; input.x = clamp(input.x + (x - D.x) * q, 2, W - 2); input.y = clamp(input.y + (y - D.y) * q, 2, H - 2); } this.drift = { e, x, y };      // from a vehicle everything slides past: go along with it
      this.pull(input, x, y, G.pull * slip * (o.walk ? 0.7 : 1) * (this.fast > 0 ? 1.25 : 1), dt, k); const near = px < 30 && !this.lost; this.on = near ? this.on + dt : Math.max(0, this.on - dt * 2); this.raise = this.on > 0.12; this.anchor = null; this.keep = 1.6;
      this.lock = clamp(this.lock + (near && G.settle && d < G.far && !o.busy && input.auto ? dt / G.settle : -dt * 1.6), 0, 1); this.long = this.lock >= 1 ? (this.long || 0) + dt : 0; this.shoot = this.lock >= 1 && (d < 7 || this.long % 0.76 < 0.32);                  // further away than a few steps it shoots in bursts, like you would
    } else { this.lock = this.on = 0; this.rest(dt, input, k, still); }
  }
  pick(dt, input, G, k, still, speed) {
    const { o } = this; let hit = this.foe && o.list.find(([e]) => e === this.foe); if (this.foe && !hit) { this.foe = null; this.lock = 0; }
    if (hit && (this.t -= dt) < 0) { this.t = 0.1; const [, , on] = this.at(hit[1]); if ((on || (o.nose && this.foe.K?.air && this.far(hit[1]) < 130)) && this.far(hit[1]) < o.reach * 1.1 && o.clear(this.foe)) this.lost = 0; else if ((this.lost += 0.1) > 0.55) { this.foe = hit = null; this.lock = 0; } }      // a post or a friend in between for a moment: hold on, but where you last saw them. A plane you chase may leave the screen: yours keeps turning after it
    if (hit) { if (!this.lost) this.spot.copy(hit[1]); return; } if (this.off > 0 || o.run || (this.t -= dt) > 0 || speed > 620) return;
    this.t = 0.1; const rest = this.idle > 0.1 || input.fire, L = this.all().filter((q) => { const px = Math.hypot(q[1] - input.x, q[2] - input.y) / k; q.s = px + q[3] * 2; return px < G.seek * (rest ? 1 : 0.55) * (q[3] < 14 ? 1.35 : 1) && !(q[0][0] === this.ban && px > 40); }), b = this.first(L); if (b) { this.take(b, 'near'); this.fast = 0; }
  }
  pull(input, x, y, r, dt, k) { const dx = x - input.x, dy = y - input.y, l = Math.hypot(dx, dy); if (l < 0.01) return; const s = Math.min(l * (1 - Math.exp(-r * dt)), TUNE.haste * k * dt) / l; input.x = clamp(input.x + dx * s, 2, this.W - 2); input.y = clamp(input.y + dy * s, 2, this.H - 2); }
  /** Nobody to hold. It stays on the place you pointed at, whatever the camera does; after a while of walking, or running, it looks ahead. */
  rest(dt, input, k, still) {
    const { o } = this, w = o.walk, ahead = (d, r) => { const [x, y] = this.at(o.from), l = Math.hypot(...d) || 1; this.pull(input, x + (d[0] / l) * 230 * k, y - (d[1] / l) * 190 * k, r, dt, k); };
    this.same = w && this.dir && w[0] * this.dir[0] + w[1] * this.dir[1] > 0.6 * Math.hypot(...w) * Math.hypot(...this.dir) ? this.same + dt : 0; this.dir = w; if (!still) { this.anchor = null; this.keep = o.hold ?? TUNE.hold; return; }
    if (w) this.keep -= dt; if (o.nose) { if (this.idle > 0.35) ahead(o.nose, 5); return; }
    if (w && (o.run || (this.keep <= 0 && this.same > 0.35))) { this.anchor = null; ahead(w, o.run ? 5 : 3.5); return; } if (!o.ground) return;
    // Left lying at the edge of the screen: it comes back in a little, so the next stroke has room both ways.
    const ex = clamp(input.x, this.W * 0.12, this.W * 0.88), ey = clamp(input.y, this.H * 0.14, this.H * 0.84); if (this.idle > 0.45 && (ex !== input.x || ey !== input.y)) { this.anchor = null; this.pull(input, ex, ey, 5, dt, k); return; }
    if (!this.anchor) { if (this.idle > 0.04) this.anchor = o.ground.clone(); return; } const [x, y, on] = this.at(this.anchor); if (!on || this.far(this.anchor) < 2.5) { this.anchor = null; if (w) this.keep = 0; return; }
    const q = Math.min(1, 16 * dt); input.x = clamp(input.x + (x - input.x) * q, 2, this.W - 2); input.y = clamp(input.y + (y - input.y) * q, 2, this.H - 2);
  }
  /** Four corners around whoever you hold; they close in until the gun fires. */
  draw(on) {
    let e = this.el; if (!on || !this.foe) { if (e) e.hidden = true; return; } if (!e) { style(); e = this.el = document.createElement('div'); e.className = 'held'; e.append(...[0, 1, 2, 3].map(() => document.createElement('i'))); document.querySelector('#cross')?.before(e); }
    const K = this.foe.K, [x, y] = this.at(this.spot), [, y2] = this.at((this.v2 ||= V()).copy(this.spot).setY(this.spot.y + 1)), r = clamp(Math.abs(y - y2) * (K ? Math.min(3.4, 1.2 + (K.long || 3) * 0.45) : 1.35), 15, this.H * 0.16) * (1.3 - 0.3 * this.lock); e.hidden = false; e.classList.toggle('lost', this.lost > 0); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.style.setProperty('--r', `${r.toFixed(1)}px`);
  }
}

// --- words, when they are needed -----------------------------------------------------------------------------------------------------------
const TOLD = 'input.told', load = () => { try { return JSON.parse(localStorage.getItem(TOLD)) || {}; } catch { return {}; } };
const HINTS = { hold: ['Your aim stays on this enemy', 'Q goes to the next one. Pull away to let go'], space: ['Space shoots', 'This weapon never fires by itself'], find: ['No need to stop and point', 'Q aims at the nearest enemy while you walk'], throw: ['Point, then press Space', 'G again puts it away'], arrows: ['The arrow keys aim too', 'Tap one towards an enemy, or hold it'] };
/** One hint at a time, each only twice in your life, and never on top of another message. */
export class Coach {
  constructor() { this.told = load(); this.wait = 4; this.now = new Set(); this.t = 0; }
  update(dt, hud, want) { this.wait -= dt; if (this.wait > 0 || hud.noteT > -0.4 || hud.bannerT > 0) return; const k = want.find((w) => w && !this.now.has(w) && (this.told[w] || 0) < 2); if (!k) return; this.now.add(k); this.told[k] = (this.told[k] || 0) + 1; this.wait = 9; try { localStorage.setItem(TOLD, JSON.stringify(this.told)); } catch { /* private window */ } hud.note(...HINTS[k], 4); }
}

/** The question, once: it goes away by itself, and is never asked again after an answer. */
export function offer(input) {
  const KEY = 'input.offer', n = +(localStorage.getItem(KEY) || 0); if (n > 1 || input.pad || document.querySelector('.padask')) return; style(); const keep = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private window */ } }; keep(n + 1);
  const e = document.createElement('div'), make = (t, s, fn) => { const b = document.createElement(t); b.textContent = s; if (fn) { b.type = 'button'; b.onclick = fn; } return b; }, done = () => { e.remove(); clearTimeout(t); removeEventListener('pad', yes); }, yes = () => { keep(9); done(); }, t = setTimeout(done, 16000); e.className = 'padask'; e.setAttribute('role', 'dialog');
  const locked = input.locked, row = make('div', ''); if (locked) row.append(make('span', 'Press P to turn it on')); else row.append(make('button', 'Yes, a touchpad', () => input.setPad(true)), make('button', 'No, a mouse', () => { keep(9); done(); })); e.append(make('b', 'Playing on a touchpad?'), make('p', 'There are controls made for it: your aim holds on to enemies while you walk. You can change back at any time.'), row); addEventListener('pad', yes); document.body.append(e);
}
let styled = false;
const style = () => {
  if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = `
.held { position: absolute; left: 0; top: 0; } .held i { position: absolute; width: 9px; height: 9px; border: 0 solid var(--cc, #fff); filter: drop-shadow(0 0 1px #14110f) drop-shadow(0 0 1px #14110f); } .held.lost { opacity: .4; }
.held i:nth-child(1) { transform: translate(calc(var(--r) * -1), calc(var(--r) * -1)); border-width: 2.5px 0 0 2.5px; } .held i:nth-child(2) { transform: translate(calc(var(--r) - 9px), calc(var(--r) * -1)); border-width: 2.5px 2.5px 0 0; }
.held i:nth-child(3) { transform: translate(calc(var(--r) * -1), calc(var(--r) - 9px)); border-width: 0 0 2.5px 2.5px; } .held i:nth-child(4) { transform: translate(calc(var(--r) - 9px), calc(var(--r) - 9px)); border-width: 0 2.5px 2.5px 0; }
.padask { position: fixed; z-index: 60; left: 50%; bottom: 96px; transform: translateX(-50%); width: min(470px, 92vw); padding: 14px 20px 17px; background: rgba(33, 29, 26, .94); color: var(--paint, #f3ecdd); border-left: 5px solid var(--gold, #ffb638); font: 500 18px/1.25 "Barlow Condensed", "Arial Narrow", sans-serif; letter-spacing: .04em; }
.padask > b { font-size: 24px; font-weight: 600; } .padask p { margin: 4px 0 12px; opacity: .88; } .padask div { display: flex; gap: 8px; } .padask span { font-weight: 600; color: var(--gold, #ffb638); } .padask button { font: inherit; font-weight: 600; padding: 7px 15px 9px; border: 0; cursor: pointer; background: rgba(243, 236, 221, .16); color: inherit; } .padask button:first-child { background: var(--paint, #f3ecdd); color: var(--ink, #211d1a); } .padask button:focus-visible { outline: 3px solid var(--gold, #ffb638); outline-offset: 2px; }
.padtry { position: relative; height: 170px; overflow: hidden; cursor: none; background: linear-gradient(#5c6a45, #79805a); touch-action: none; } .padtry > small { position: absolute; left: 12px; top: 8px; color: #fff; text-shadow: 0 1px 2px #14110f; pointer-events: none; }
.padtry .man { position: absolute; left: -7px; top: -17px; width: 14px; height: 34px; background: radial-gradient(circle at 50% 5px, #2a2521 5px, transparent 5.5px), linear-gradient(#2a2521, #2a2521) 50% 12px / 14px 13px no-repeat, linear-gradient(90deg, #2a2521 5px, transparent 5px 9px, #2a2521 9px) 0 25px / 14px 9px no-repeat; } .padtry .man.hit { filter: brightness(3) sepia(1); }
.padtry .dot { position: absolute; left: 0; top: 0; } .padtry .dot::before, .padtry .dot::after { content: ""; position: absolute; background: var(--cc, #fff); box-shadow: 0 0 0 1.5px #14110f; } .padtry .dot::before { width: 22px; height: 3px; margin: -1.5px -11px; } .padtry .dot::after { width: 3px; height: 22px; margin: -11px -1.5px; }`; document.head.append(s);
};

/** A small field in the settings where you feel the changes at once: the same finger, the same help, three men walking about. */
export function tryOut(input) {
  style(); const box = document.createElement('div'), dot = document.createElement('div'), say = document.createElement('small'); box.className = 'padtry'; dot.className = 'dot'; say.textContent = 'Try it here: rest your finger near a man, then flick to the next one';
  const men = [0, 1, 2].map((i) => { const e = document.createElement('div'); e.className = 'man'; return { e, p: V(), i, t: i * 2, hit: 0 }; }); box.append(say, ...men.map((m) => m.e), dot); const feel = new Feel(), guide = new Guide(); guide.at = (p) => [p.x, p.y, true]; guide.far = () => 10;
  const I = { x: 60, y: 90, dx: 0, dy: 0, auto: true, fire: false, arrows: new Set(), arrow: null, hit: () => false, glide() {} }; let last = 0, live = false, over = false; const list = men.map((m) => [m, m.p]);
  box.onpointerenter = (e) => { if (!input.pad) return; over = true; const r = box.getBoundingClientRect(); I.x = e.clientX - r.left; I.y = e.clientY - r.top; }; box.onpointerleave = () => { over = false; guide.reset(); };
  box.onmousemove = (e) => { const [x, y] = feel.move(e.movementX, e.movementY, e.timeStamp, 810); I.dx += x; I.dy += y; I.x = clamp(I.x + x, 4, box.clientWidth - 4); I.y = clamp(I.y + y, 4, 166); };
  const frame = (now) => { if (!box.isConnected) { live = false; return; } requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0.001, 0.05), W = box.clientWidth; last = now; if (!W || !input.pad) return; for (const m of men) { m.t += dt; m.p.set(W * (0.25 + 0.25 * m.i) + Math.sin(m.t * 0.55) * W * 0.09, 92 + Math.sin(m.t * 0.8 + m.i) * 28, 0); m.e.style.transform = `translate(${m.p.x.toFixed(1)}px,${m.p.y.toFixed(1)}px)`; }
    I.auto = input.auto; if (over) guide.update(dt, I, null, W, 810, { from: men[0].p, list, clear: () => true, reach: 99, grip: { ...GRIPS.rifle, seek: 85 } }); I.dx = I.dy = 0; for (const m of men) m.e.classList.toggle('hit', guide.shoot && guide.foe === m); dot.style.transform = `translate(${I.x.toFixed(1)}px,${I.y.toFixed(1)}px)`; };
  box.start = () => { if (!live) { live = true; requestAnimationFrame(frame); } }; return box;
}

/** The keys in groups with a heading; one is open at a time, so nobody has to read all of them. `groups`: [[name, [[key, what]]]]. */
export function keyGroups(box, groups, pad) {
  const add = (tag, text) => { const d = document.createElement(tag); d.textContent = text; return d; }, all = pad ? [['Touchpad', PAD_KEYS], ...groups.map(([n, l]) => [n, keyList(l, true).slice(PAD_KEYS.length)])] : groups, was = box.group || all[0][0];
  box.replaceChildren(...all.map(([name, list]) => { const d = document.createElement('details'), g = document.createElement('div'); d.append(add('summary', name), g); g.append(...list.flatMap(([k, t]) => [add('b', k), add('span', t)])); d.open = name === was; d.ontoggle = () => { if (d.open) { box.group = name; for (const o of box.children) if (o !== d) o.open = false; } }; return d; }));
}
