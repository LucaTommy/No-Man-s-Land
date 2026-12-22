import { V, clamp } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ } from './land.js';
import { charge } from './arms.js';
import { flight, locks } from './missile.js';
import { onSea } from './ride.js';

// Aiming the ship's mortar. G lifts the camera until you see as far as the bomb flies, and the pointer reaches every spot in range without
// scrolling a map: the further you point from the middle, the further the view slides. Click to fire and stay up there to watch it land.
// G, the right button or the throttle brings you back to the bridge. Four corners frame the ground the bomb will tear up, drawn with the
// same strokes as the crosshair; a second, golden frame closes on the spot where a bomb is coming down.

// On the modern ships this is the target view for everything that steers itself. It works under way, the number keys pick the weapon, every
// vehicle that can be locked on is marked, and a missile without a lock flies to wherever you point until it finds something.
const MODES = { missile: ['Homing missile', 'Homing missile'], fly: ['Missile you fly', 'You fly it with the pointer'], 1: ['Guided shell', 'Guided shell'], 2: ['Barrage', 'Barrage, every shell loaded'], 3: ['Air burst', 'Air burst, for people in the open'], mirv: ['Leviathan', 'Leviathan, nine warheads'] };
const box = (cls) => { const e = document.createElement('div'); e.className = `bomb ${cls}`; e.innerHTML = '<i></i><i></i><i></i><i></i><b></b><small></small>'; e.hidden = true; e.b = e.querySelector('b'); e.s = e.querySelector('small'); document.querySelector('#marks').after(e); return e; };
const put = (e, v) => { if (e.txt !== v) e.textContent = e.txt = v; };

export class MortarSight {
  constructor(player, hud, audio) { Object.assign(this, { player, hud, audio, ship: null, at: V(), aim: box('aim'), fall: box('fall') }); }
  get on() { return !!this.ship; }
  /** G on the bridge. */
  toggle(ship) {
    if (this.on) return this.close(); const M = ship.mortar, D = M.D, no = !D.smart && !M.ammo && !M.left ? 'No bombs left' : !ship.still && !D.smart ? (ship.K.tank ? 'Stop the tank first' : 'Stop the ship first') : ''; if (no) return this.hud.note('Mortar', no, 2);
    this.ship = ship; this.smart = !!D.smart; this.modes = [...(ship.vls ? ['missile'] : []), ...(D.heads ? ['mirv'] : ship.K.vls?.pilot ? this.player.world.ghost ? [1, 2, 3] : ['fly', 2, 3] : this.smart ? [1, 2, 3] : [])]; if (!this.modes.includes(this.mode)) this.mode = this.modes[0]; this.ranges(ship); this.wide = D.blast[0] * (D.heads ? 0.5 : 0.75); this.player.spy = { reach: this.smart ? Math.max(this.far, D.range[1]) : this.far, rim: ship.K.tank ? [120, 360] : [260, 760], zoom: 0.5, modes: this.smart }; this.hud.note(this.smart ? 'Target view' : 'Mortar', this.smart ? `${this.modes.map((k, i) => `${i + 1} ${MODES[k][0].toLowerCase()}`).join(', ')}. Click to fire, the ship keeps sailing. G: back to the bridge` : ship.K.tank ? 'Click where the bomb should land. Wheel: closer or further. H: back to the tank' : 'Click where the bomb should land. Wheel: closer or further. G: back to the bridge', 6);
  }
  ranges(v) { [this.near, this.far] = this.mode === 'missile' ? [40, v.vls.D.range] : this.mode === 'fly' ? [40, 780] : v.mortar.D.range; }
  /** The missile you were flying goes on alone, down onto the last spot you pointed at. */
  release() { const o = this.o; this.o = this.over = null; if (o && !o.dead) o.pilot.dive = true; if (this.player.spy && this.view) this.player.spy = this.view; }
  /** You are the missile: the camera rides on it and the pointer steers. After the hit you stay a moment to see it burn. */
  ride(input, s, v, W, H) {
    const o = this.o, I = o.pilot, p = o.p, now = v.fleet.match.now, pl = this.player; this.fall.hidden = true; v.I.mark = null;
    if (o.dead || now - this.t0 > o.life + 3) { this.aim.hidden = true; input.tap = input.fire = false; if (!this.over) { this.over = now; pl.spy.eye = p.clone(); if (o.shot) this.hud.note('Shot down', 'Their automatic guns got your missile', 2); } if (now - this.over > 1.8) this.release(); return; }
    const { origin: e, direction: d } = pl.ray.ray, k = (p.y - e.y) / d.y, x = e.x + d.x * k - p.x, z = e.z + d.z * k - p.z, l = Math.hypot(x, z); if (l > 4) { I.x = x / l; I.z = z / l; }
    const g = this.at.copy(pl.ground); onSea(g, pl.camera); I.mark = v.fleet.missiles.find(s.team, g, p, { range: 260 }, 9, pl.mark); o.at.copy(g); if (input.tap && input.button === 0 && o.t > o.boost) { I.dive = true; this.audio.play('latch'); } input.tap = input.fire = false;
    const N = I.mark; this.frame(this.aim, N ? (this.on_ ||= V()).copy(N.pos) : g, 0.4, W, H); this.aim.classList.toggle('wait', o.life - o.t < 4); put(this.aim.b, N ? N.K.name : I.dive ? 'Diving' : input.pad ? 'Space to dive' : 'Click to dive'); put(this.aim.s, `${Math.max(0, Math.ceil(o.life - o.t))} s of fuel`);
  }
  close() { if (this.o) this.release(); this.view = null; this.ship = null; this.player.spy = null; this.aim.hidden = this.fall.hidden = true; }

  /** After the hands have moved, so it knows where the pointer is now. ride.js keeps the guns quiet meanwhile. `away`: you are doing something else. */
  update(input, s, away, W, H) {
    const v = this.ship; if (!v) return; const go = !this.smart && ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].some((k) => input.held(k) || input.hit(k)), back = input.tap && input.button === 2; if (back) input.tap = input.aim = false;
    if (this.o && back && !away) { this.release(); return; }
    if (away || back || go || !s.alive || s.ride !== v || v.driver !== s || !v.live || !v.still) { this.close(); return; }
    if (this.o) { this.ride(input, s, v, W, H); return; }
    const p = this.at.copy(this.player.ground); onSea(p, this.player.camera); let dx = p.x - v.pos.x, dz = p.z - v.pos.z; const l = Math.hypot(dx, dz) || 1, k = clamp(l, this.near + 5, this.far - 5) / l; dx *= k; dz *= k;
    p.x = clamp(v.pos.x + dx, 2 - HX, HX - 2); p.z = clamp(v.pos.z + dz, 2 - HZ, HZ - 2); p.y = Math.max(0.3, terrain.at(p.x, p.z) + 0.4);
    if (this.smart) {
      const other = this.modes[input.slot]; if (other && other !== this.mode) { this.mode = other; this.ranges(v); this.audio.play('latch'); } const X = v.fleet.missiles, pilot = this.mode === 'fly', fly = pilot || this.mode === 'missile'; this.mark = pilot ? null : fly || this.mode === 1 ? X.find(s.team, p, v.pos, { range: this.far }, 45) : null; if (!fly && this.mark?.K.air) this.mark = null; v.aim.copy(p); v.I.mark = fly ? this.mark : null;
      for (const o of v.fleet.list) if (o !== this.mark && !o.K.still && locks(o, s.team, v.pos) && (fly || !o.K.air) && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < this.far) this.hud.mark(`t${v.fleet.list.indexOf(o)}`, o.pos, 'can', o.K.name, true, false);
      if (fly) { if (input.tap && input.button === 0) { if (v.vls.ready) { const o = v.spear(s, this.mark, pilot); if (pilot) { this.o = o; this.over = null; this.t0 = v.fleet.match.now; this.view = this.player.spy; this.player.spy = { reach: 0, rim: [130, 320], zoom: 0.45, modes: true, eye: o.p }; } } else { this.hud.note('Missiles', v.vls.ammo || v.vls.left ? `Loading, ${Math.ceil(v.vls.load)} s` : 'Empty. Your harbour fills them up', 1.5); this.audio.play('dry_fire'); } } input.tap = input.fire = false; this.draw(v, p, Math.abs(k - 1) > 0.02 ? (k > 1 ? 'Too close' : 'Out of range') : '', W, H); return; }
    }
    const M = v.mortar; if (input.tap && input.button === 0) { if (M.ready) v.mortarAt = { x: p.x, z: p.z, mode: this.mode, mark: this.mark }; else { this.hud.note('Mortar', M.ammo || M.left ? `Loading, ${Math.ceil(M.load)} s` : 'No bombs left', 1.5); this.audio.play('dry_fire'); } } input.tap = input.fire = false;
    this.draw(v, p, Math.abs(k - 1) > 0.02 ? (k > 1 ? 'Too close' : 'Out of range') : '', W, H);
  }
  /** One frame on the ground at `p`, `wide` times the size of the crater's reach. The camera looks down at a slant, so it is less tall than wide. */
  frame(e, p, wide, W, H) {
    const cam = this.player.camera, q = this.hud.px(p, cam, W, H), m = (H / (2 * this.player.dist * Math.tan((cam.fov * Math.PI) / 360))) * this.wide * wide; e.hidden = false;
    e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; e.style.setProperty('--w', `${m.toFixed(1)}px`); e.style.setProperty('--h', `${(m * 0.77).toFixed(1)}px`);
  }
  draw(v, p, far, W, H) {
    const fly = (this.mode === 'missile' || this.mode === 'fly') && this.smart, M = fly ? v.vls : v.mortar, l = Math.hypot(p.x - v.pos.x, p.z - v.pos.z), T = this.smart ? (this.mode === 'fly' ? 15 : fly ? 1 + l / M.D.speed : flight(l, M.D)) : (2 * charge(l) * 0.827) / 9.8, N = this.mark; this.frame(this.aim, N ? (this.on_ ||= V()).copy(N.pos) : p, this.smart ? { missile: 1, fly: 1.4, 1: 1, 2: 2.4, 3: 1.5, mirv: 9.5 }[this.mode] : 1, W, H); this.aim.classList.toggle('wait', !M.ready || !!far);
    put(this.aim.b, far || (N ? `Locked: ${N.K.name}` : `${Math.round(l)} m`)); put(this.aim.s, M.ready ? this.smart ? `${MODES[this.mode][1]}, ${Math.round(T)} s. ${M.ammo}/${M.mag}` : `${Math.round(T)} s in the air` : M.ammo || M.left ? `Loading, ${Math.ceil(M.load)} s` : 'No bombs left');
    const B = v.bomb, left = B ? B.T - (v.M.now - B.t) : 0; this.fall.hidden = !(left > 0); if (left > 0) { this.frame(this.fall, (this.hit ||= V()).set(B.x, Math.max(0.3, terrain.at(B.x, B.z) + 0.4), B.z), 1 + (left / B.T) * 0.9, W, H); put(this.fall.b, `${Math.ceil(left)}`); }
  }
  /** A bomb came down while you watch from above: you are far from it, but you still hear and feel it. */
  landed(p) { const v = this.ship; if (!v?.bomb || Math.hypot(v.bomb.x - p.x, v.bomb.z - p.z) > 30) return; this.audio.play('explosion_low', { vol: 1.2 }); this.audio.play('explosion', { vol: 0.5, rate: 0.75 }); const fx = this.player.world.fx; fx.shake = Math.max(fx.shake, 0.7); }
}
