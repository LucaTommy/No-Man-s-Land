import * as THREE from 'three';
import { clamp, rand } from '../math.js';
import { MAP } from './maps/index.js';

// What you have to do, said and shown the same way everywhere: the card under the clock, the marks in the world, the signs on the map and
// the things that stand at a place. `act` is the one word for a place, seen from your side:
// take, hold (flags), plant, cover, guard, defuse (sabotage), next (the coming zone), closed, ruin.

const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`, list = (L, w = 'and') => (L.length > 1 ? `${L.slice(0, -1).join(', ')} ${w} ${L.at(-1)}` : L[0] || '');
export const WORD = { take: 'Take', hold: 'Hold', plant: 'Blow up', cover: 'Guard', guard: 'Protect', defuse: 'Defuse', next: 'Next', break: 'Break', mend: 'Repair' };
/** Orange: go and get it. Blue: keep it. Red: at once. */
export const TINT = { take: '#ffb638', plant: '#ffb638', cover: '#ffb638', next: '#e9dcc0', hold: '#7cb8ea', guard: '#7cb8ea', defuse: '#ff5a3c', break: '#ffb638', mend: '#ff5a3c' };

const STEPS = {
  front: ['Push the front line', ['Only two places are open: theirs at the front, and yours', 'Stand at their flag with more soldiers than they have', 'When it falls, the next one opens. More places, more points']],
  sabotage: ['Blow up their three sites', ['Go to a site with the bomb sign', 'Stand at it for about 10 seconds to plant the charge', 'Guard it for 35 seconds until it blows up. Protect your own three']],
  zones: ['Hold the hot zones', ['Only the two places with orange smoke give points', 'Take them and stay there', 'After three minutes the zones move. Be there first']],
  attack: ['Take the cape, step by step', ['Land from the boats and take the places marked 1', 'Then 2, then 3: the fort', 'Every soldier you lose counts. Take it before they run out']],
  defend: ['Stop the landing', ['Hold the place they attack now, marked with red smoke', 'If it falls, go back to the next number', 'You win when the clock or their soldiers run out']],
  plain: ['Hold more flags than they do', ['Stand at a flag with more soldiers than they have', 'Every flag you hold gives points all the time', MAP.powers ? 'Each flag also gives your army a power' : JSON.stringify(MAP.fleet || '').includes('"train"') ? 'Drive the armoured train to a station to help take it' : 'The most points win']],
};

export const act = (R, f, T) => {
  if (R.op) return R.op.act(f, T); const S = R.S, k = R.kind, own = f.owner === T; if (k === 'plain') return ''; if (f.ruin) return 'ruin';
  if (k === 'sabotage') return own ? (S.fuse[f.id] > 0 || S.plant[f.id] > 0.1 ? 'defuse' : 'guard') : S.fuse[f.id] > 0 ? 'cover' : 'plant';
  if (k === 'zones' && f.shut) return S.zoneT < 45 && S.next?.includes(f.id) ? 'next' : 'closed'; return f.shut ? 'closed' : own ? 'hold' : 'take';
};
/** Which step of the landing a place belongs to: 1, 2 or 3. */
export const step = (R, f) => (R.kind === 'landing' ? R.steps().findIndex((L) => L.includes(f.id)) + 1 : 0);
export const brief = (R, T) => { if (R.op) return R.op.brief(T); const [title, steps] = STEPS[R.kind === 'landing' ? (T === R.S.att ? 'attack' : 'defend') : R.kind]; return { title, steps }; };

/** The card: { act, head, how }. */
export function goal(R, T) {
  const S = R.S, F = R.match.flags, by = (a) => F.filter((f) => act(R, f, T) === a), names = (L, w) => list(L.map((f) => f.name), w), plus = 'Have more soldiers at the flag than they do';
  if (R.kind === 'front') { const a = by('take'), b = by('hold'); return a.length ? { act: 'take', head: `Take ${names(a)}`, how: b.length ? `${plus}. Hold ${names(b)} behind you` : plus } : { act: 'hold', head: `Hold ${names(b)}`, how: 'You have pushed them all the way back' }; }
  if (R.kind === 'sabotage') {
    const secs = (f) => Math.ceil(S.fuse[f.id] || 0), d = F.filter((f) => f.owner === T && S.fuse[f.id] > 0).sort((a, b) => S.fuse[a.id] - S.fuse[b.id])[0], c = by('cover')[0], p = by('defuse')[0]; if (d) return { act: 'defuse', head: `Defuse ${d.name}: ${secs(d)}`, how: 'Go there and stand at the charge until the bar is full' };
    if (c) return { act: 'cover', head: `Guard ${c.name}: ${secs(c)}`, how: 'Keep them away from the charge until it blows up' }; if (p) return { act: 'defuse', head: `Save ${p.name}`, how: 'They are planting a charge. Drive them off' };
    return { act: 'plant', head: `Blow up ${names(by('plant'), 'or')}`, how: 'Stand at one for about 10 seconds to plant a charge' };
  }
  if (R.kind === 'zones') { const a = by('take'), n = by('next'), L = F.filter((f) => !f.shut); return S.zoneT < 25 && n.length ? { act: 'take', head: `Go to ${names(n)}`, how: `These two are hot in ${Math.ceil(S.zoneT)} seconds` } : { act: a.length ? 'take' : 'hold', head: a.length ? `Take ${names(a)}` : `Hold ${names(L)}`, how: `Only the two hot zones give points. They move in ${clock(S.zoneT)}` }; }
  if (R.kind === 'landing') { const us = T === S.att, a = by('take'), L = us ? a : F.filter((f) => !f.shut); return { act: us ? 'take' : 'hold', head: L.length ? `${us ? 'Take' : 'Hold'} ${names(L)}` : 'The cape is yours', how: us ? `Step ${Math.min(3, S.stage + 1)} of 3. ${S.tickets} soldiers left` : `Step ${Math.min(3, S.stage + 1)} of 3. They have ${S.tickets} soldiers left` }; }
  return { act: 'take', head: 'Take and hold the flags', how: 'The more you hold, the faster you get points' };
}

// --- on the map ---------------------------------------------------------------------------------------------------------------------------
const INK = '#2b211a', PAPER = '#f8efd6', OURS = '#22679e', THEIRS = '#b52f18';
/** Under the flags: the zones, and the arrows that say who pushes where. */
export function under(C, R, T, small, t) {
  const x = C.x, S = R.S, by = R.by, at = (p) => C.at({ x: p.x, z: p.z }), ring = (f, r) => { x.beginPath(); for (let i = 0; i < 40; i++) x.lineTo(...at({ x: f.x + Math.cos(i * 0.157) * r, z: f.z + Math.sin(i * 0.157) * r })); x.closePath(); };
  const arrow = (p, q, col, w) => { const [a, b] = at(p), [c, d] = at(q), l = Math.hypot(c - a, d - b); if (l < 30) return; const ux = (c - a) / l, uy = (d - b) / l, from = Math.min(l * 0.2, 24), to = l - Math.min(l * 0.25, small ? 12 : 26), run = (t * 26) % 18; const path = () => { x.beginPath(); x.moveTo(a + ux * from - uy * w * 0.35, b + uy * from + ux * w * 0.35); const n = to - w * 1.5; x.lineTo(a + ux * n - uy * w * 0.6, b + uy * n + ux * w * 0.6); x.lineTo(a + ux * n - uy * w * 1.5, b + uy * n + ux * w * 1.5); x.lineTo(a + ux * to, b + uy * to); x.lineTo(a + ux * n + uy * w * 1.5, b + uy * n - ux * w * 1.5); x.lineTo(a + ux * n + uy * w * 0.6, b + uy * n - ux * w * 0.6); x.lineTo(a + ux * from + uy * w * 0.35, b + uy * from - ux * w * 0.35); x.closePath(); }; x.save(); x.lineJoin = 'round'; path(); x.strokeStyle = PAPER; x.lineWidth = small ? 2.5 : 4; x.stroke(); x.fillStyle = col; x.fill(); if (!small) { x.setLineDash([7, 11]); x.lineDashOffset = -run; x.strokeStyle = 'rgba(248,239,214,.75)'; x.lineWidth = 2; x.beginPath(); x.moveTo(a + ux * from, b + uy * from); x.lineTo(a + ux * (to - w * 1.6), b + uy * (to - w * 1.6)); x.stroke(); } x.restore(); };
  if (R.kind === 'zones') for (const f of R.match.flags) { const k = act(R, f, T); if (k === 'closed') continue; x.save(); ring(f, 46); if (k === 'next') { x.setLineDash([8, 7]); x.lineDashOffset = -t * 14; x.strokeStyle = INK; x.lineWidth = small ? 3 : 5; x.stroke(); x.strokeStyle = '#ffb638'; x.lineWidth = small ? 1.6 : 3; x.stroke(); } else { x.fillStyle = `rgba(255,140,30,${0.34 + 0.12 * Math.sin(t * 3)})`; x.fill(); x.strokeStyle = PAPER; x.lineWidth = small ? 3 : 6; x.stroke(); x.strokeStyle = '#e8740c'; x.lineWidth = small ? 1.8 : 3.5; x.stroke(); } x.restore(); }
  if (R.kind === 'front' && S.order.length) { const L = S.order.map((id) => by[id]), i = L.findIndex((f) => f.owner !== 0), j = L.length - 1 - [...L].reverse().findIndex((f) => f.owner !== 1), w = small ? 4 : 8, B = R.match.bases; if (i >= 0) arrow(i ? L[i - 1] : B[0], L[i], T === 0 ? OURS : THEIRS, w); if (j < L.length) arrow(j < L.length - 1 ? L[j + 1] : B[1], L[j], T === 1 ? OURS : THEIRS, w); }
  if (R.kind === 'landing') { const col = T === S.att ? OURS : THEIRS, L = R.steps(); if (!small) for (let i = Math.max(1, S.stage + 1); i < L.length; i++) for (const id of L[i]) { const p = L[i - 1].map((k) => by[k]).sort((a, b) => Math.hypot(a.x - by[id].x, a.z - by[id].z) - Math.hypot(b.x - by[id].x, b.z - by[id].z))[0]; x.save(); x.setLineDash([3, 9]); x.lineCap = 'round'; x.lineWidth = 4; x.strokeStyle = INK; x.beginPath(); x.moveTo(...at(p)); x.lineTo(...at(by[id])); x.stroke(); x.restore(); } for (const [id, a, b] of S.shore || []) if (by[id].owner !== S.att) arrow({ x: a, z: b }, by[id], col, small ? 4 : 8); }
}
/** The sign of a place. False: draw the ordinary flag. */
export function sign(C, R, f, T, r, t) {
  const k = act(R, f, T); if (!k || R.kind === 'front' || k === 'closed') return false; const [a, b] = C.at(f), x = C.x, col = k === 'ruin' ? '#3a332d' : f.owner < 0 ? '#6d6152' : f.owner === T ? OURS : THEIRS, hurry = k === 'defuse' || k === 'cover' || k === 'mend'; let txt = f.id, R0 = r * 1.35; if (R.kind === 'sabotage' && C.stem) C.stem(f, 15);
  x.save(); x.translate(a, b); x.beginPath();
  if (R.kind === 'sabotage') { if (f.owner === T) { x.moveTo(-R0, -R0); x.quadraticCurveTo(0, -R0 * 0.72, R0, -R0); x.lineTo(R0, R0 * 0.1); x.quadraticCurveTo(R0 * 0.9, R0 * 0.95, 0, R0 * 1.35); x.quadraticCurveTo(-R0 * 0.9, R0 * 0.95, -R0, R0 * 0.1); x.closePath(); } else x.arc(0, 0, R0, 0, 7); }
  else if (R.kind === 'zones') for (let i = 0; i < 6; i++) x.lineTo(Math.cos(i * 1.0472) * R0 * 1.12, Math.sin(i * 1.0472) * R0 * 1.12); else { x.rect(-R0, -R0, R0 * 2, R0 * 2); txt = String(step(R, f) || f.id); }
  x.closePath(); x.shadowColor = 'rgba(40,28,18,.55)'; x.shadowBlur = 5; x.fillStyle = k === 'next' ? PAPER : col; x.fill(); x.shadowColor = 'transparent'; x.lineWidth = r > 9 ? 3 : 2; x.strokeStyle = hurry && Math.sin(t * 10) > 0 ? '#ffb638' : k === 'next' ? '#e8740c' : PAPER; x.stroke();
  if (R.kind === 'sabotage' && f.owner !== T && k !== 'ruin') { x.beginPath(); x.moveTo(R0 * 0.62, -R0 * 0.78); x.quadraticCurveTo(R0 * 0.95, -R0 * 1.6, R0 * 1.5, -R0 * 1.35); x.strokeStyle = INK; x.lineWidth = r > 9 ? 4 : 2.6; x.stroke(); x.beginPath(); x.arc(R0 * 1.55, -R0 * 1.35, r * (0.34 + 0.12 * Math.sin(t * 9)), 0, 7); x.fillStyle = '#ffb638'; x.fill(); x.strokeStyle = '#b5410f'; x.lineWidth = 1.5; x.stroke(); }
  if (k === 'ruin') { x.strokeStyle = '#ff5a3c'; x.lineWidth = r > 9 ? 4 : 2.6; x.beginPath(); x.moveTo(-R0, -R0); x.lineTo(R0, R0); x.moveTo(R0, -R0); x.lineTo(-R0, R0); x.stroke(); }
  const h = Math.abs(f.hold) < 1 && f.hold ? Math.abs(f.hold) : 0; if (h && !f.shut) { x.fillStyle = f.hold < 0 === (T === 0) ? '#6fb4ea' : '#f0866c'; x.fillRect(-R0, R0 * 1.5, R0 * 2 * h, r > 9 ? 5 : 3); }
  x.fillStyle = k === 'next' ? INK : PAPER; x.font = `600 ${Math.round(r * 1.7)}px "Barlow Condensed"`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 0, 1); x.restore(); return true;
}
/** What to do there, on a coloured strip over the sign. */
export function word(C, R, f, T, r) {
  const k = act(R, f, T); if (!WORD[k]) return; const S = R.S, n = S.fuse[f.id] > 0 ? ` ${Math.ceil(S.fuse[f.id])}` : k === 'next' ? ` ${clock(S.zoneT)}` : R.op && f.lock && R.op.who(f).s === 1 ? ` ${Math.ceil(R.op.who(f).t)}` : '', [a, b] = C.at(f), x = C.x, t = ((R.op?.tag(f, k) || WORD[k]) + n).toUpperCase(); x.font = '600 17px "Barlow Condensed"'; const w = x.measureText(t).width + 16, y = b - r * 1.4 - (R.kind === 'sabotage' ? 24 : 19); x.fillStyle = INK; x.fillRect(a - w / 2 - 2, y - 13, w + 4, 26); x.fillStyle = TINT[k]; x.fillRect(a - w / 2, y - 11, w, 22); x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, a, y + 1);
}

// --- in the world -------------------------------------------------------------------------------------------------------------------------
/** Sabotage: fuel tanks and ammunition crates to blow up, and the charge with its red lamp. Zones and the landing: coloured smoke. */
export class Stage {
  constructor(scene, R, ground) {
    this.R = R; this.t = 0; this.puff = 0; this.sites = []; if (R.kind !== 'sabotage') return;
    const M = (color, roughness = 0.7, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), red = M('#a3301c', 0.5, 0.4), band = M('#e0a526', 0.6), wood = M('#6f5a3c', 0.9), dark = M('#23262a', 0.6, 0.3), can = new THREE.CylinderGeometry(0.62, 0.62, 1.7, 14), hoop = new THREE.CylinderGeometry(0.645, 0.645, 0.24, 14), crate = new THREE.BoxGeometry(1.25, 0.8, 0.9), strap = new THREE.BoxGeometry(0.2, 0.83, 0.93), pack = new THREE.BoxGeometry(0.7, 0.35, 0.5), bulb = new THREE.SphereGeometry(0.13, 10, 8);
    for (const f of R.match.flags) {
      let best = null, bs = 1e9; const y0 = ground(f.px, f.pz); for (let i = 0; i < 8; i++) { const a = i * 0.785, x = f.px + Math.cos(a) * 3.1, z = f.pz + Math.sin(a) * 3.1, s = Math.max(...[[0, 0], [1.4, 0], [-1.4, 0], [0, 1.2], [0, -1.2]].map(([u, v]) => Math.abs(ground(x + u, z + v) - y0))); if (s < bs - 0.02) { bs = s; best = { x, z }; } }
      const g = new THREE.Group(), put = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }; for (const [x, z] of [[-0.75, -0.55], [0.6, -0.6]]) { put(can, red, x, 0.85, z); put(hoop, band, x, 1.15, z); } put(crate, wood, -0.5, 0.4, 0.75); put(strap, band, -0.5, 0.4, 0.75); put(crate, wood, 0.95, 0.4, 0.7); put(crate, wood, 0.2, 1.2, 0.72); put(strap, band, 0.2, 1.2, 0.72);
      const c = new THREE.Group(), p = new THREE.Mesh(pack, dark), lamp = new THREE.Mesh(bulb, new THREE.MeshBasicMaterial({ color: '#ff2a12' })); lamp.position.set(0, 0.28, 0); c.add(p, lamp); c.position.set(0.2, 1.78, 0.72); g.add(c); g.position.set(best.x, ground(best.x, best.z) - 0.05, best.z); scene.add(g); const box = R.world.solids.add(best.x, best.z, 2.7, 2.2, 1.6, 0); this.sites.push({ f, g, c, lamp, box, y: g.position.y + 2.1 });
    }
  }
  update(dt) {
    const R = this.R, S = R.S, P = R.fx.P, M = R.match; this.t += dt; for (const s of this.sites) { const on = !s.f.ruin, hot = S.fuse[s.f.id] > 0; if (s.g.visible !== on) { s.g.visible = on; if (s.box) s.box.on = on; } s.c.visible = hot || S.plant[s.f.id] > 0.15; const lit = hot && Math.sin(this.t * (S.fuse[s.f.id] < 10 ? 26 : 11)) > 0; s.lamp.visible = lit; if (lit && Math.random() < dt * 9) P.add({ p: s.g.position.clone().add(new THREE.Vector3(0.2, 2.05, 0.72)), life: 0.16, size: [1.4, 2.6], col: [4, 0.5, 0.2], spr: 18, add: 1 }); }
    if (R.kind !== 'zones' && R.kind !== 'landing') return; if ((this.puff -= dt) > 0) return; this.puff = 0.16; const col = R.kind === 'zones' ? [1, 0.42, 0.04] : [0.78, 0.07, 0.05];
    for (const f of M.flags) if (!f.shut && !f.ruin && M.away(f) < 420) P.add({ p: new THREE.Vector3(f.px + 2.2 + rand(-0.2, 0.2), Math.max(f.y, -0.5) + 0.4, f.pz - 2.2 + rand(-0.2, 0.2)), v: new THREE.Vector3(rand(0.5, 1.2), rand(2.6, 4), rand(-0.3, 0.5)), life: rand(4, 6.5), size: [0.5, rand(2.6, 4)], col: col.map((c) => c * rand(0.8, 1.1)), alpha: 0.55, spr: 5 + ((Math.random() * 3) | 0), drag: 0.25, fadeIn: 0.05, spin: rand(-0.4, 0.4) });
  }
}
