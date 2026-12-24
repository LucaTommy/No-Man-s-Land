import { MAP } from './maps/index.js';
import { clamp, clamp01, damp } from '../math.js';
import { HX, HZ } from './land.js';
import { Front } from './atlas.js';
import { powerOf } from './powers.js';
import { ARMIES } from './guns.js';
import { unit } from '../fit.js';
import { sign, under, word, step } from './goals.js';

// Everything that moves on the battle map: the small one in the corner, the one you open with M and the one you deploy from all use
// the same drawing. And what you can do with it: look around, zoom, set a marker, send your squad.

export const INK = '#2b211a', PAPER = '#f8efd6', OURS = '#22679e', SQUAD = '#4b7d1c', THEIRS = '#b52f18', ME = '#f2a51d', FONT = '"Barlow Condensed"';
export const LAYERS = [['men', 'Soldiers'], ['cars', 'Vehicles'], ['front', 'Front line'], ['names', 'Names'], ['fights', 'Recent fighting']];
const S = Math.SQRT1_2, Q = 0.764, turn = (yaw) => { const x = -Math.sin(yaw), z = -Math.cos(yaw); return Math.atan2((x + z) * S * Q, (x - z) * S); };

/** A canvas with a window on the sheet. `k`: screen pixels per metre, (cx, cz): the place in the middle of (mx, my). */
export class Chart {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); }
  /** Everything on it is drawn for a screen of normal size and grows with the interface: `u`, see fit.js. */
  size() { const r = this.c.getBoundingClientRect(), u = (this.u = unit()), d = Math.min(2, devicePixelRatio), w = Math.round(r.width * d), h = Math.round(r.height * d); if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; } this.x.setTransform(d * u, 0, 0, d * u, 0, 0); this.d = d; return [(this.w = r.width / u), (this.h = r.height / u)]; }
  turn(yaw) { return turn(yaw); }
  lift() { return 0; }
  wipe() { this.x.fillStyle = '#211d1a'; this.x.fillRect(0, 0, this.w, this.h); }
  frame(pic, cx, cz, k, mx, my) { Object.assign(this, { pic, cx, cz, k, mx, my }); }
  at(p) { const x = p.x - this.cx, z = p.z - this.cz; return [this.mx + (x - z) * S * this.k, this.my + (x + z) * S * Q * this.k]; }
  back(a, b) { const u = (a - this.mx) / (S * this.k), v = (b - this.my) / (S * Q * this.k); return { x: this.cx + (u + v) / 2, z: this.cz + (v - u) / 2 }; }
  sheet() { const { x, pic, k } = this, z = k / pic.scale, [a, b] = pic.at({ x: this.cx, z: this.cz }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(pic, this.mx - a * z, this.my - b * z, pic.width * z, pic.height * z); }
  /** Draws in metres. */
  metres(fn) { const { x, k } = this; x.save(); const [a, b] = this.at({ x: 0, z: 0 }); x.transform(S * k, S * Q * k, -S * k, S * Q * k, a, b); fn(x); x.restore(); }
  label(t, a, b, size = 16, col = INK, align = 'center', halo = 'rgba(248,239,214,.92)') { const x = this.x; x.font = `600 ${size}px ${FONT}`; x.textAlign = align; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = size * 0.26; x.strokeStyle = halo; x.strokeText(t, a, b); x.fillStyle = col; x.fillText(t, a, b); }

  flag(f, team, r, on, t) {
    const [a, b] = this.at(f), x = this.x, fight = f.near[0] && f.near[1], col = f.owner < 0 ? '#6d6152' : f.owner === team ? OURS : THEIRS, turnt = Math.abs(f.hold) < 1 && f.hold !== 0; x.save(); if (f.shut) x.globalAlpha = 0.42; x.translate(a, b); if (on) { x.strokeStyle = INK; x.lineWidth = 5; x.strokeRect(-r - 5, -r - 5, r * 2 + 10, r * 2 + 10); x.strokeStyle = ME; x.lineWidth = 3; x.strokeRect(-r - 5, -r - 5, r * 2 + 10, r * 2 + 10); }
    x.rotate(Math.PI / 4); x.shadowColor = 'rgba(40,28,18,.55)'; x.shadowBlur = 5; x.shadowOffsetY = 2; x.fillStyle = col; x.fillRect(-r, -r, r * 2, r * 2); x.shadowColor = 'transparent'; x.strokeStyle = fight && Math.sin(t * 8) > 0 ? ME : PAPER; x.lineWidth = r > 9 ? 2.5 : 1.8; x.strokeRect(-r, -r, r * 2, r * 2);
    if (turnt) { const by = f.hold < 0 ? 0 : 1; x.fillStyle = by === team ? '#6fb4ea' : '#f0866c'; const h = r * 2 * Math.abs(f.hold); x.globalAlpha = f.shut ? 0.35 : 0.75; x.beginPath(); x.rect(-r, r - h, r * 2, h); x.fill(); x.globalAlpha = 1; } x.restore(); x.fillStyle = PAPER; x.font = `600 ${Math.round(r * 1.55)}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(f.id, a, b + 1);
  }
  base(b, col, on, r = 13) { const x = this.x, [a, c] = this.at(b); x.beginPath(); x.moveTo(a, c - r * 1.1); x.lineTo(a + r, c - r * 0.2); x.lineTo(a + r, c + r * 0.9); x.lineTo(a - r, c + r * 0.9); x.lineTo(a - r, c - r * 0.2); x.closePath(); x.fillStyle = col; x.fill(); x.strokeStyle = on ? ME : PAPER; x.lineWidth = on ? 4 : 2; x.stroke(); }
  /** A helicopter from above: an egg of a hull, a long tail with its little rotor, and the blades across. */
  heli(v, a, b, r, col) {
    const x = this.x, k = r * 1.1, draw = (w, c) => { x.strokeStyle = c; x.fillStyle = c; x.lineWidth = w; x.beginPath(); x.ellipse(k * 0.35, 0, k * 0.8, k * 0.46, 0, 0, 7); x.fill(); x.stroke(); x.beginPath(); x.moveTo(-k * 0.3, 0); x.lineTo(-k * 1.6, 0); x.moveTo(-k * 1.55, -k * 0.42); x.lineTo(-k * 1.55, k * 0.42); x.stroke(); };
    x.save(); x.translate(a, b); x.rotate(this.turn(v.yaw, v.pos)); x.lineCap = 'round'; const blades = (w, c) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); for (const s of [-1, 1]) { x.moveTo(k * (0.35 - 1.05), -k * 1.05 * s); x.lineTo(k * (0.35 + 1.05), k * 1.05 * s); } x.stroke(); };
    blades(k * 0.24 + 3, PAPER); draw(k * 0.26 + 3, PAPER); draw(k * 0.26, col); blades(k * 0.24, col); x.beginPath(); x.arc(k * 0.35, 0, k * 0.22, 0, 7); x.fillStyle = PAPER; x.fill(); x.restore();
  }
  motor(v, r, col) {
    if (v.K.rails) { const x = this.x; for (const w of v.wagons) { const [p, q] = this.at(v.spot(w.i)), k = Math.max(4, r * 0.5); x.beginPath(); x.rect(p - k, q - k * 0.7, k * 2, k * 1.4); x.fillStyle = w.broke || v.ko ? INK : col; x.strokeStyle = PAPER; x.lineWidth = 2; x.stroke(); x.fill(); } return; }
    const [a, b] = this.at(v.pos, this.lift(v)), x = this.x; if (v.K.heli) return this.heli(v, a, b, r, col); if (v.K.air) { const k = r * (v.K.job === 'bomber' ? 1.35 : 1.05); x.save(); x.translate(a, b); x.rotate(this.turn(v.yaw, v.pos)); x.beginPath(); for (const [p, q] of [[1.5, 0], [1.1, 0.25], [0.5, 0.25], [0.1, 1.6], [-0.35, 1.6], [-0.2, 0.25], [-1, 0.18], [-1.2, 0.65], [-1.5, 0.65], [-1.4, 0], [-1.5, -0.65], [-1.2, -0.65], [-1, -0.18], [-0.2, -0.25], [-0.35, -1.6], [0.1, -1.6], [0.5, -0.25], [1.1, -0.25]]) x.lineTo(p * k, q * k); x.closePath(); x.lineJoin = 'round'; x.strokeStyle = PAPER; x.lineWidth = 3; x.stroke(); x.fillStyle = col; x.fill(); x.restore(); return; }
    const box = (l, w) => { x.beginPath(); x.rect(-l, -w, l * 2, w * 2); x.stroke(); x.fill(); }; x.save(); x.translate(a, b); x.fillStyle = col || PAPER; x.strokeStyle = col ? PAPER : INK; x.lineWidth = 3; x.save(); x.rotate(this.turn(v.yaw, v.pos)); box(r * 1.35, r * (v.K.tank ? 0.95 : 0.65)); x.restore(); if (v.K.tank) { x.rotate(this.turn(v.yaw + v.ty, v.pos)); x.lineWidth = 2; x.fillStyle = INK; x.beginPath(); x.rect(0, -r * 0.16, r * 2.2, r * 0.32); x.fill(); x.beginPath(); x.arc(0, 0, r * 0.5, 0, 7); x.fill(); } x.restore(); }
  man(p, yaw, r, col, dot = false) { const [a, b] = this.at(p), x = this.x; if (a < -9 || b < -9 || a > this.w + 9 || b > this.h + 9) return; x.beginPath(); if (dot) x.arc(a, b, r, 0, 7); else { const q = this.turn(yaw, p), c = Math.cos(q), s = Math.sin(q); x.moveTo(a + c * r * 1.7, b + s * r * 1.7); x.lineTo(a - c * r - s * r, b - s * r + c * r); x.lineTo(a - c * r * 0.4, b - s * r * 0.4); x.lineTo(a - c * r + s * r, b - s * r - c * r); x.closePath(); } x.strokeStyle = PAPER; x.lineWidth = Math.min(3, r * 0.7); x.lineJoin = 'round'; x.stroke(); x.fillStyle = col; x.fill(); }
  pin(p, r, txt) { let [a, b] = this.at(p); const x = this.x; x.beginPath(); x.moveTo(a, b); x.bezierCurveTo(a - r * 0.4, b - r, a - r, b - r * 1.2, a - r, b - r * 1.9); x.arc(a, b - r * 1.9, r, Math.PI, 0); x.bezierCurveTo(a + r, b - r * 1.2, a + r * 0.4, b - r, a, b); x.closePath(); x.fillStyle = ME; x.strokeStyle = INK; x.lineWidth = 1.8; x.fill(); x.stroke(); x.beginPath(); x.arc(a, b - r * 1.9, r * 0.38, 0, 7); x.fillStyle = INK; x.fill(); if (txt) this.label(txt, a, b + 12, 16); }
}

export class Table {
  constructor(hud) { this.hud = hud; this.front = new Front(); this.on = Object.fromEntries(LAYERS.map(([k]) => [k, true])); this.fights = []; this.t = 0; }
  fight(s) { this.fights.push({ x: s.pos.x, z: s.pos.z, t: 14, team: s.team }); if (this.fights.length > 60) this.fights.shift(); }
  tick(dt) { this.t += dt; this.fights = this.fights.filter((f) => (f.t -= dt) > 0); }

  /** Everything on the sheet. `o`: { small, r, pick, me } */
  paint(C, war, o = {}) {
    const M = war.match, s = this.hud.me, T = s.team, x = C.x, on = o.small ? { men: 1, cars: 1, front: 1 } : this.on, r = o.r || 4; C.sheet(); this.front.update(M, T, M.bases);
    if (C.solid) C.border(this.front, on.front); else if (on.front) {
      C.metres((q) => { q.imageSmoothingEnabled = true; const a = this.front.st / 2; q.beginPath(); q.rect(-HX, -HZ, HX * 2, HZ * 2); q.clip(); q.globalAlpha = o.small ? 0.6 : 1; q.drawImage(this.front.c, -HX, -HZ, this.front.c.width * a, this.front.c.height * a); q.globalAlpha = 1; q.lineCap = 'round'; const w = (o.small ? 2.2 : 3) / C.k; for (const [k, col] of [[1, 'rgba(32,96,150,.95)'], [-1, 'rgba(178,44,22,.95)']]) { q.beginPath(); for (const [a0, b0, a1, b1] of this.front.lines) { const l = Math.hypot(a1 - a0, b1 - b0) || 1, nx = ((b1 - b0) / l) * k * w * 0.55, nz = (-(a1 - a0) / l) * k * w * 0.55; q.moveTo(a0 + nx, b0 + nz); q.lineTo(a1 + nx, b1 + nz); } q.strokeStyle = col; q.lineWidth = w; q.stroke(); } });
    }
    if (on.fights) for (const f of this.fights) { const [a, b] = C.at(f), k = 4.5; x.globalAlpha = clamp01(f.t / 8) * 0.9; x.beginPath(); x.moveTo(a - k, b - k); x.lineTo(a + k, b + k); x.moveTo(a + k, b - k); x.lineTo(a - k, b + k); x.strokeStyle = PAPER; x.lineWidth = 4; x.stroke(); x.strokeStyle = f.team === T ? OURS : THEIRS; x.lineWidth = 2; x.stroke(); x.globalAlpha = 1; }
    if (on.names && !o.small) { for (const h of war.picture.tops) { const [a, b] = C.at(h); x.fillStyle = '#7d522b'; x.beginPath(); x.moveTo(a, b - 5); x.lineTo(a + 5, b + 3); x.lineTo(a - 5, b + 3); x.fill(); C.label(`${h.h} m`, a + 8, b, 14, '#7d522b', 'left'); } }
    if (on.names && !o.small && war.world.slides) for (const z of war.world.slides.list) { if (!war.world.slides.loose(z)) continue; const [a, b] = C.at({ x: z.x + z.dx * z.len * 0.4, z: z.z + z.dz * z.len * 0.4 }); C.label(z.rest > 0 || z.t >= 0 ? (MAP.peak ? 'Rocks came down' : 'Snow came down') : MAP.peak ? 'Loose rock' : 'Loose snow', a, b, 15, MAP.peak ? '#6b5a44' : '#3f6f93'); }
    const G = M.rules; if (G) under(C, G, T, o.small, this.t); this.route(C, war, o.small);
    if (on.men) { for (const m of M.armies[T]) { if (m === s) continue; const mine = m.squad === s.squad; if (m.alive && (!m.ride || m.ride.K.chute)) C.man(m.pos, m.yaw, r * (mine ? 1.25 : 0.95), mine ? SQUAD : OURS); else if (m.state === 'down' && mine) C.man(m.pos, 0, r * 1.2, '#e0563a', true); } for (const e of M.armies[1 - T]) if (e.alive && !e.ride && war.known(e)) C.man(e.pos, 0, r * 0.95, THEIRS, true); }
    if (on.cars) for (const v of M.fleet.list) { if (!v.live || v === s.ride || (v.K.air && !v.shown) || (v.K.still && v.side === null)) continue; const t = v.side; if (t === 1 - T && M.now - v.seen[T] > 2.5) continue; C.motor(v, r * (v.K.tank ? 1.9 : 1.6), t === null ? (v.K.air ? '#8b7a62' : null) : t === T ? (v.crew.some((m) => m?.squad === s.squad) ? SQUAD : OURS) : THEIRS); }
    M.bases.forEach((b, i) => C.base(b, i === T ? OURS : THEIRS, o.pick === 'H' && i === T, o.small ? 8 : 12)); const R = o.small ? 8.5 : 13; for (const f of M.flags) { if (o.small) { const p = C.at(f); if (p[0] < 12 || p[1] < 12 || p[0] > C.w - 12 || p[1] > C.h - 12) continue; } const cold = G && G.act(f, T) === 'closed'; if (!G || o.pick === f.id || s.squad.order?.g === f || !sign(C, G, f, T, R, this.t)) C.flag(f, T, cold ? R * 0.72 : R, o.pick === f.id || s.squad.order?.g === f, this.t); if (G && !o.small) word(C, G, f, T, R); if (on.names && !o.small) { const [a, b] = C.at(f); C.label(G && cold && step(G, f) ? `${step(G, f)}. ${f.name}` : f.name, a, b + 34, cold ? 15 : 19, cold ? '#7d6a55' : undefined); const P = powerOf(f); if (P) C.label(P.short, a, b + 51, 14, '#7d522b'); } }
    if (!o.small && on.men) for (const m of s.squad.men) if (m !== s && m.alive) { const [a, b] = C.at(m.pos), many = C.k < 1.4; if (!many) C.label(m.name, a, b - 14, 15, SQUAD); }
    const order = s.squad.order?.g; if (order && !order.id) { const [a, b] = C.at(order); x.strokeStyle = PAPER; x.lineWidth = 5; const c = () => { x.beginPath(); x.moveTo(a - 9, b + 6); x.lineTo(a, b - 8); x.lineTo(a + 9, b + 6); x.stroke(); }; c(); x.strokeStyle = SQUAD; x.lineWidth = 3; c(); if (!o.small) C.label('Squad', a, b + 18, 15, SQUAD); }
    if (o.me) { const p = o.me, yaw = s.ride ? (s.ride.K.tank ? s.ride.yaw + s.ride.ty : s.ride.yaw) : war.player.f.yaw, [a, b] = C.at(p), q = C.turn(yaw, p), l = o.small ? 46 : 60, g = x.createRadialGradient(a, b, 4, a, b, l); g.addColorStop(0, 'rgba(242,165,29,.6)'); g.addColorStop(1, 'rgba(242,165,29,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(a, b); x.arc(a, b, l, q - 0.5, q + 0.5); x.closePath(); x.fill(); if (s.ride && !s.ride.K.chute) C.motor(s.ride, 8, ME); else { const R2 = o.small ? 6.5 : 8; C.man(p, yaw, R2 + 2, INK); C.man(p, yaw, R2, ME); } }
    if (war.way) { const [a, b] = C.at(war.way), d = Math.round(Math.hypot(war.way.x - war.player.f.pos.x, war.way.z - war.player.f.pos.z)); if (!o.small || (a > 6 && b > 20 && a < C.w - 6 && b < C.h - 4)) C.pin(war.way, o.small ? 5 : 8, o.small || !o.me ? '' : `${d} m`); }
  }
  /** The way to your marker: dots along the paths soldiers use. */
  route(C, war, small) {
    const W = war.way; if (!W?.path?.length || !this.hud.me.alive) return; const x = C.x, dash = () => { x.beginPath(); W.path.forEach((p, i) => { const [a, b] = C.at(p); if (i) x.lineTo(a, b); else x.moveTo(a, b); }); }; x.lineJoin = x.lineCap = 'round'; x.setLineDash([0.1, small ? 6 : 8]); dash(); x.strokeStyle = INK; x.lineWidth = small ? 4.4 : 6; x.stroke(); dash(); x.strokeStyle = ME; x.lineWidth = small ? 2.8 : 4; x.stroke(); x.setLineDash([]);
  }
  /** Darkens the edges, so words on them stay readable whatever lies below. */
  rim(C, top, bottom, left = 0, right = 0) { const x = C.x, { w, h } = C, f = (g, a, b, c, d) => { g.addColorStop(0, 'rgba(33,29,26,.94)'); g.addColorStop(0.55, 'rgba(33,29,26,.8)'); g.addColorStop(1, 'rgba(33,29,26,0)'); x.fillStyle = g; x.fillRect(a, b, c, d); }; f(x.createLinearGradient(0, 0, 0, top), 0, 0, w, top); f(x.createLinearGradient(0, h, 0, h - bottom), 0, h - bottom, w, bottom); if (left) f(x.createLinearGradient(0, 0, left, 0), 0, 0, left, h); if (right) f(x.createLinearGradient(w, 0, w - right, 0), w - right, 0, right, h); }
  /** A scale of 100 or 200 m. */
  ruler(C, a, b) { const m = C.k > 2.2 ? 50 : C.k > 1.1 ? 100 : 200, l = m * C.k, x = C.x; x.strokeStyle = PAPER; x.lineWidth = 2; x.beginPath(); x.moveTo(a, b - 6); x.lineTo(a, b); x.lineTo(a + l, b); x.lineTo(a + l, b - 6); x.stroke(); x.fillStyle = PAPER; x.font = `500 16px ${FONT}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(`${m} m`, a + 8, b - 6); }
}

/** Pan and zoom shared by both big maps. */
export class View {
  constructor() { this.z = 1; this.x = this.zz = 0; this.p = { x: 0, z: 0 }; this.want = 1; }
  home() { this.want = this.z = 1; this.p.x = this.p.z = 0; }
  /** Fits the sheet into a box on the screen. */
  frame(C, pic, x0, y0, w, h, dt) { const fit = Math.min(w / (pic.width / pic.scale), h / (pic.height / pic.scale)); this.z = damp(this.z, this.want, 14, dt); this.fit = fit; if (this.hold) { const [a, b, q] = this.hold; C.frame(pic, this.p.x, this.p.z, fit * this.z, x0 + w / 2, y0 + h / 2); const n = C.back(a, b); this.p.x += q.x - n.x; this.p.z += q.z - n.z; if (Math.abs(this.z - this.want) < 0.004) this.hold = null; } this.keep(); C.frame(pic, this.p.x, this.p.z, fit * this.z, x0 + w / 2, y0 + h / 2); }
  keep() { const k = clamp01((this.z - 1) / 0.6); this.p.x = clamp(this.p.x, -HX * k, HX * k); this.p.z = clamp(this.p.z, -HZ * k, HZ * k); }
  /** The spot under the pointer stays under the pointer. */
  zoom(C, a, b, d) { if (!d) return; this.hold = [a, b, C.back(a, b)]; this.want = clamp(this.want * Math.exp(-d * 3), 1, 7); }
  drag(C, dx, dy) { const u = dx / (S * C.k), v = dy / (S * Q * C.k); this.p.x -= (u + v) / 2; this.p.z -= (v - u) / 2; this.hold = null; this.keep(); }
}

/** What the pointer is on: { title, lines }. */
export function tell(C, war, me, a, b) {
  const M = war.match, T = me.team, near = (p, r) => { const [x, y] = C.at(p); return Math.hypot(x - a, y - b) < r; }, from = war.player.f.pos, far = (p) => Math.hypot(p.x - from.x, p.z - from.z), walk = (d) => (d < 200 ? `${Math.round(d)} m away` : `${Math.round(d)} m away, ${Math.max(1, Math.round(d / 270))} min on foot`);
  for (const f of M.flags) if (near(f, 24)) { const fight = f.near[0] && f.near[1], L = [f.owner < 0 ? 'Nobody holds it' : `Held by ${ARMIES[f.owner].name}`]; const P = powerOf(f), N = M.rules?.panel(f, T); if (P) L.unshift(P.has); if (N) L.unshift(f.shut || !N.n ? (f.ruin ? 'Destroyed' : N.n) : N.t); if (fight) L.push(`Fighting: ${f.near[T]} of ours, ${f.near[1 - T]} of theirs`); else if (f.near[T]) L.push(`${f.near[T]} of ours are there`); if (Math.abs(f.hold) < 1 && f.hold) L.push(`${f.pull < 0 ? ARMIES[0].name : f.pull > 0 ? ARMIES[1].name : 'Nobody'} is taking it`); if (me.alive) L.push(walk(far(f))); return { f, title: f.name, lines: L }; }
  for (let i = 0; i < 2; i++) if (near(M.bases[i], 20)) return { title: M.bases[i].name, lines: [i === T ? 'Tanks and jeeps start here' : 'Stay out of it'] };
  for (const v of M.fleet.list) if (v.live && v !== me.ride && (!v.K.air || v.shown) && (v.side !== 1 - T || M.now - v.seen[T] < 2.5) && near(v.pos, 16)) return { title: v.K.name, lines: [v.side === null ? 'Empty, take it' : v.side === T ? `${v.people.length} on board${v.room(me) ? ', room for you' : ''}` : 'Enemy', `${Math.ceil(v.health * 100)}% left`] };
  for (const m of me.squad.men) if (m !== me && m.alive && near(m.pos, 12)) return { title: m.name, lines: ['Your squad', walk(far(m.pos))] }; return null;
}

/** The map you open with M. The world keeps going: you can still walk, but the pointer belongs to the map. */
export class BigMap {
  constructor(war, hud, act, chart, view) {
    const $ = (s) => document.querySelector(s); Object.assign(this, { war, hud, act, el: $('#whole'), tip: $('#tip'), cur: $('#mapcur'), view, C: chart, open: false });
    $('#layers').replaceChildren(...LAYERS.map(([k, n]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.className = 'on'; b.onclick = () => { const t = hud.sheet; t.on[k] = !t.on[k]; b.classList.toggle('on', t.on[k]); }; return b; })); $('#map-me').onclick = () => { const p = war.player.f.pos; this.view.p = { x: p.x, z: p.z }; this.view.want = 3.2; this.view.hold = null; }; $('#map-all').onclick = () => { const V = this.view; V.want = 1; V.hold = null; V.wantYaw = Math.round(V.wantYaw / (Math.PI * 2)) * Math.PI * 2; V.wantTilt = 0.92; }; $('#map-clear').onclick = () => act.clear();
  }
  show(on, input) { if (on === this.open) return; this.open = on; this.el.hidden = !on; this.hud.el.hud.classList.toggle('mapping', on); this.down = this.right = null; if (on) { this.keep = { x: input.x, y: input.y }; this.view.home(); input.fire = input.aim = false; } else if (this.keep) { input.x = this.keep.x; input.y = this.keep.y; input.fire = input.aim = false; } }
  /** Takes the pointer before your soldier sees it. */
  update(dt, input) {
    if (input.pad) { input.arrow = null; input.glide(dt); input.dx = input.dy = 0; input.busy = true; }      // the arrow keys move the pointer here too
    const C = this.C, [w, h] = C.size(), side = w > 900 ? 250 : 0; C.wipe(); this.view.frame(C, this.war.picture, side, 64, w - side, h - 108, dt); this.hud.sheet.paint(C, this.war, { r: 4 + Math.min(3, this.view.z * 0.5), me: this.war.player.f.pos }); this.hud.sheet.rim(C, 70, 80, side);
    const u = C.u; this.btn = input.fire; this.rb = input.aim && !input.pad; const a = input.x / u, b = input.y / u, over = [...this.el.querySelectorAll('button')].find((o) => { if (o.hidden) return false; const r = o.getBoundingClientRect(); return input.x >= r.left && input.x <= r.right && input.y >= r.top && input.y <= r.bottom; }); for (const o of this.el.querySelectorAll('button')) o.classList.toggle('over', o === over); if (!over) this.view.zoom(C, a, b, input.zoom);
    const send = () => this.act.send(C.back(a, b), this.hit?.f), turns = input.held('ShiftLeft') || input.held('ShiftRight');
    // Right button: a click sends the squad, a drag turns the map. So does Shift with the left one.
    if (input.tap && input.button === 2) { if (input.pad) { if (!over) send(); } else if (!over) this.right = { x: a, y: b, far: 0 }; } else if (input.tap) { if (over) over.click(); else this.down = { a, b, x: a, y: b, far: 0, turns }; }
    if (this.right) { const d = this.right; d.far += Math.hypot(a - d.x, b - d.y); if (d.far > 7) this.view.spin(a - d.x, b - d.y); d.x = a; d.y = b; if (!this.rb) { this.right = null; if (d.far <= 7) send(); } }
    if (this.down) { const d = this.down; if (input.fire) { d.far += Math.hypot(a - d.x, b - d.y); if (d.far > 7) d.turns ? this.view.spin(a - d.x, b - d.y) : this.view.drag(C, a - d.x, b - d.y, a, b); d.x = a; d.y = b; } else { this.down = null; if (d.far <= 7 && !d.turns) { if (this.hit?.f) this.act.send(null, this.hit.f); else this.act.mark(C.back(d.a, d.b)); } } }
    const t = over ? null : tell(C, this.war, this.hud.me, a, b); this.hit = t; this.hud.tell(this.tip, t, a, b, w, h, t?.f ? 'Click to send your squad' : ''); this.cur.style.transform = `translate(${a}px,${b}px)`; this.cur.classList.toggle('hand', !!this.down?.far); $c('#map-clear').hidden = !this.war.way;
    input.fire = input.aim = input.tap = false; input.zoom = input.moved = 0; this.held = { x: a * u, y: b * u, fire: this.btn, aim: this.rb }; input.x = this.keep.x; input.y = this.keep.y;
  }
  /** And gives it back afterwards. */
  after(input) { if (!this.open || !this.held) return; this.keep.x = input.x; this.keep.y = input.y; input.x = this.held.x; input.y = this.held.y; input.fire = this.held.fire; if (!input.pad) input.aim = this.held.aim; this.held = null; }
}
const $c = (s) => document.querySelector(s);

/** Your own marker, with the way to it. */
export function marker(war, p) { const F = war.map.field, o = F.open(clamp(p.x, 4 - HX, HX - 4), clamp(p.z, 4 - HZ, HZ - 4), 16); if (!o) return null; return { x: o.x, z: o.z, flow: F.flow(o.x, o.z), path: [], t: 0 }; }
export function follow(way, war, from) {
  const F = war.map.field, p = { x: from.x, z: from.z }, out = {}, L = [{ ...p }]; if (F.far(way.flow, p.x, p.z) > 5000) { way.path = [L[0], { x: way.x, z: way.z }]; return; } for (let i = 0; i < 160; i++) { if (!F.ahead(way.flow, p, out, 12) || Math.hypot(out.x - p.x, out.z - p.z) < 0.5) break; p.x = out.x; p.z = out.z; L.push({ ...p }); if (Math.hypot(p.x - way.x, p.z - way.z) < 4) break; } L.push({ x: way.x, z: way.z }); way.path = L;
}
