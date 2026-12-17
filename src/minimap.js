import { clamp } from './math.js';
import { terrain } from './ground.js';

const S = Math.SQRT1_2, HALF = 30, PX = 10;                 // metres drawn each way, pixels per metre of the fixed drawing
const PAPER = '#f3ecdd', RED = '#f0604a', BLUE = '#7cb8ea', GOLD = '#ffb638';

/** The round map. It is turned like the camera, so up on the map is up on the screen, and it only shows what you know. */
export class MiniMap {
  constructor(canvas, arena) {
    this.cv = canvas; this.x = canvas.getContext('2d'); this.R = 96; this.k = 4.1; const r = Math.min(2, globalThis.devicePixelRatio || 1); canvas.width = canvas.height = (this.R * 2 + 12) * r; this.r = r;
    this.base = document.createElement('canvas'); this.base.width = this.base.height = HALF * 2 * PX; this.paint(arena);
  }
  /** The fixed part; drawn again when a wall has come down. */
  paint(arena) {
    const c = this.base, x = c.getContext('2d'), at = (v) => (v + HALF) * PX, E = 24; x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = 'rgba(20,20,20,.62)'; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = 'rgba(243,236,221,.13)'; x.lineWidth = 3; for (let i = -c.width; i < c.width; i += 15) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + c.width, c.width); x.stroke(); }          // hatched: out of bounds
    x.clearRect(at(-E), at(-E), E * 2 * PX, E * 2 * PX); x.fillStyle = 'rgba(96,92,82,.66)'; x.fillRect(at(-E), at(-E), E * 2 * PX, E * 2 * PX);
    for (const c of terrain.pits) { x.fillStyle = 'rgba(28,24,20,.6)'; x.beginPath(); x.arc(at(c.x), at(c.z), c.bowl * 0.9 * PX, 0, 7); x.fill(); }
    for (const b of arena.solids.list) { if (b.tag === 'barrel' || Math.abs(b.x) > HALF || Math.abs(b.z) > HALF) continue; x.save(); x.translate(at(b.x), at(b.z)); x.rotate(-Math.atan2(b.s, b.c)); x.fillStyle = b.h > 1.45 ? 'rgba(232,225,208,.82)' : 'rgba(232,225,208,.36)'; const w = Math.max(b.hw, 0.2), d = Math.max(b.hd, 0.2); x.fillRect(-w * PX, -d * PX, w * 2 * PX, d * 2 * PX); x.restore(); }
  }
  /** Metres from you to pixels on the disc. `edge` keeps it on the rim when it is too far away. */
  at(p, edge = 0) { const dx = p.x - this.o.x, dz = p.z - this.o.z; let x = (dx - dz) * S * this.k, y = (dx + dz) * S * this.k; const l = Math.hypot(x, y), m = this.R - edge; if (l > m) { if (!edge) return null; x *= m / l; y *= m / l; } return { x, y }; }

  draw({ me, sight, fighters, pickups, live, gates, supply, think }) {
    const x = this.x, R = this.R, k = this.k; this.o = me.pos; x.setTransform(this.r, 0, 0, this.r, 0, 0); x.clearRect(0, 0, R * 2 + 12, R * 2 + 12); x.translate(R + 6, R + 6);
    x.save(); x.beginPath(); x.arc(0, 0, R, 0, 7); x.clip(); x.save(); x.rotate(Math.PI / 4); x.scale(k / PX, k / PX); x.drawImage(this.base, (-me.pos.x - HALF) * PX, (-me.pos.z - HALF) * PX); x.restore();
    const a = Math.atan2(-Math.sin(sight.yaw) - Math.cos(sight.yaw), -Math.sin(sight.yaw) + Math.cos(sight.yaw)), g = x.createRadialGradient(0, 0, 0, 0, 0, Math.min(R, sight.reach * k)); g.addColorStop(0, 'rgba(255,248,228,.5)'); g.addColorStop(1, 'rgba(255,248,228,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, a - sight.half, a + sight.half); x.fill();

    const dot = (p, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill(); };
    for (const o of pickups) { const p = this.at(o.o.position); if (p) { x.fillStyle = PAPER; if (o.kind === 'plate') x.fillRect(p.x - 3, p.y - 4, 6, 8); else if (o.kind === 'medkit') { x.fillRect(p.x - 1, p.y - 4, 2.4, 8); x.fillRect(p.x - 4, p.y - 1, 8, 2.4); } else for (let i = -1; i < 2; i++) x.fillRect(p.x + i * 3 - 1, p.y - 3, 2, 6); } }
    for (const s of sight.sounds) { const p = this.at(s); if (!p) continue; const u = s.t / s.life; x.globalAlpha = (1 - u) * (0.4 + 0.6 * s.loud); dot(p, 2.2, s.kind === 'shot' ? RED : s.kind === 'voice' ? GOLD : PAPER); x.globalAlpha = 1; }
    for (const q of sight.ghosts) { const p = this.at(q.at); if (!p) continue; x.globalAlpha = clamp(q.t / 5, 0, 0.9); x.strokeStyle = RED; x.lineWidth = 1.6; x.beginPath(); x.arc(p.x, p.y, 3.6, 0, 7); x.stroke(); x.globalAlpha = 1; }
    const arrow = (p, yaw, s, c) => { const r = Math.atan2(-Math.sin(yaw) - Math.cos(yaw), -Math.sin(yaw) + Math.cos(yaw)); x.save(); x.translate(p.x, p.y); x.rotate(r); x.fillStyle = c; x.strokeStyle = 'rgba(20,20,20,.8)'; x.lineWidth = 1; x.beginPath(); x.moveTo(s, 0); x.lineTo(-s * 0.75, s * 0.72); x.lineTo(-s * 0.35, 0); x.lineTo(-s * 0.75, -s * 0.72); x.closePath(); x.fill(); x.stroke(); x.restore(); };
    for (const f of fighters) { if (f === me || f.dead || !(f.shown || think)) continue; const p = this.at(f.pos); if (p) arrow(p, f.yaw, 6.5, RED); }
    for (const q of live) if (q.type === 'frag' || (q.type === 'charge' && q.by === me)) { const p = this.at(q.p); if (p) dot(p, 3, GOLD); }
    arrow({ x: 0, y: 0 }, me.yaw, 8.5, BLUE); x.restore();

    // Rim, compass, and the letters of the gates on the edge when they are far away.
    x.strokeStyle = 'rgba(243,236,221,.55)'; x.lineWidth = 1.4; x.beginPath(); x.arc(0, 0, R, 0, 7); x.stroke(); x.lineWidth = 1; for (let i = 0; i < 72; i++) { const t = (i / 72) * 6.2832, l = i % 9 ? 3 : 7; x.beginPath(); x.moveTo(Math.cos(t) * R, Math.sin(t) * R); x.lineTo(Math.cos(t) * (R - l), Math.sin(t) * (R - l)); x.stroke(); }
    const plate = (p, t, back, ink, s = 8.5) => { x.save(); x.translate(p.x, p.y); x.rotate(Math.PI / 4); x.fillStyle = back; x.fillRect(-s * 0.8, -s * 0.8, s * 1.6, s * 1.6); x.restore(); x.fillStyle = ink; x.font = '600 12.5px "Barlow Condensed"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, p.x, p.y + 0.8); };
    for (const [t, dx, dy] of [['N', S, -S], ['E', S, S], ['S', -S, S], ['W', -S, -S]]) plate({ x: dx * (R - 1), y: dy * (R - 1) }, t, 'rgba(24,22,20,.92)', PAPER, 7.5);
    for (const q of gates) plate(this.at(q.p, 13), q.name, q.hot ? RED : 'rgba(24,22,20,.75)', q.hot ? '#fff' : 'rgba(243,236,221,.8)');
    if (supply) { const p = this.at(supply, 13); x.fillStyle = BLUE; x.fillRect(p.x - 6, p.y - 5, 12, 10); x.strokeStyle = '#16212b'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(p.x - 6, p.y - 1); x.lineTo(p.x + 6, p.y - 1); x.moveTo(p.x, p.y - 3); x.lineTo(p.x, p.y + 1.4); x.stroke(); }
  }
}
