import * as THREE from 'three';
import { say } from '../lang.js';
import { MAPS, NAMES, NEWS } from '../hub.js';
import { mine, orders } from '../honours.js';
import { levelOf, rankOf, total } from '../rank.js';
import { BATTLES, SLIDES } from './data.js';

// What is painted on the map table, the notice board, the screen and the desk, as you see it from afar. Up close the page lies there instead.
const PAPER = '#cdbf9f', INK = '#2b2723', RED = '#8f2f22', TYPE = '"Courier New", Courier, monospace', SANS = '"Barlow Condensed", "Arial Narrow", sans-serif';
const spot = (i) => { const s = Math.sin(i * 91.7) * 43758.5; return s - Math.floor(s); };
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
let ribbons = null;
export async function pictures() { ribbons = await load('medals.webp'); const L = await Promise.all([...MAPS.map((m) => load(`maps/${m.id}.jpg`)), load(SLIDES[0])]), O = Object.fromEntries(MAPS.map((m, i) => [m.id, L[i]])); O[SLIDES[0].slice(5, -4)] = L[MAPS.length]; return O; }

const make = (w, h, paint) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.redo = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); paint(g, w, h); t.needsUpdate = true; }; t.redo(); return t; };
/** Writes a text into a width and tells where it ended. */
const text = (g, s, x, y, w, line, most = 9) => { const W = say(s).split(' '); let a = '', n = 0; for (const k of W) { if (a && g.measureText(`${a} ${k}`).width > w) { g.fillText(a, x, y); y += line; a = k; if (++n >= most - 1) break; } else a = a ? `${a} ${k}` : k; } g.fillText(a, x, y); return y + line; };
const fit = (g, s, x, y, w, size, font, weight = '') => { let k = size; do g.font = `${weight} ${k}px ${font}`; while (g.measureText(s).width > w && (k -= 2) > 8); g.fillText(s, x, y); };
const cover = (g, img, x, y, w, h) => { if (!img) { g.fillStyle = '#777'; g.fillRect(x, y, w, h); return; } const k = Math.max(w / img.width, h / img.height), a = w / k, b = h / k; g.drawImage(img, (img.width - a) / 2, (img.height - b) / 2, a, b, x, y, w, h); };
const paper = (g, x, y, w, h, turn = 0, tone = '#d8ccb0', fn) => { g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(turn); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; g.shadowOffsetY = 5; g.fillStyle = tone; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent'; g.translate(-w / 2, -h / 2); fn?.(w, h); g.fillStyle = RED; g.beginPath(); g.arc(w / 2, 8, 5.5, 0, 7); g.fill(); g.restore(); };

/** The sheet under the photographs: hills, roads, rivers and the front in red and blue pencil. */
export const chart = () => make(1536, 876, (g, w, h) => {
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.lineWidth = 1.2; for (let i = 0; i < 9; i++) { const cx = spot(i + 1) * w, cy = spot(i + 40) * h, R = 60 + spot(i + 9) * 130; for (let r = R; r > 12; r -= 17) { g.strokeStyle = `rgba(120,92,54,${0.16 + 0.1 * spot(r)})`; g.beginPath(); for (let a = 0; a <= 44; a++) { const t = (a / 44) * Math.PI * 2, k = r * (1 + 0.16 * Math.sin(t * 3 + i) + 0.09 * Math.sin(t * 5 + i * 2)); g[a ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * k * 1.4, cy + Math.sin(t) * k); } g.stroke(); } }
  g.strokeStyle = 'rgba(84,112,122,.5)'; g.lineWidth = 9; g.beginPath(); g.moveTo(-20, h * 0.7); g.bezierCurveTo(w * 0.3, h * 0.4, w * 0.5, h * 0.95, w + 20, h * 0.35); g.stroke(); g.strokeStyle = 'rgba(92,60,38,.5)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(spot(i + 3) * w, -10); g.bezierCurveTo(spot(i + 5) * w, h * 0.4, spot(i + 7) * w, h * 0.6, spot(i + 11) * w, h + 10); g.stroke(); }
  g.strokeStyle = 'rgba(60,48,34,.17)'; g.lineWidth = 1; for (let x = 0; x < w; x += 96) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 96) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (const [c, dy] of [['rgba(150,44,30,.55)', 0], ['rgba(44,74,120,.5)', 26]]) { g.strokeStyle = c; g.lineWidth = 6; g.beginPath(); for (let i = 0; i <= 30; i++) g[i ? 'lineTo' : 'moveTo']((i / 30) * w, h * 0.5 + dy + Math.sin(i * 0.9) * 26 + Math.sin(i * 0.35) * 40); g.stroke(); }
  g.strokeStyle = 'rgba(90,70,44,.28)'; g.lineWidth = 2; for (const x of [w / 3, (w * 2) / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62); v.addColorStop(0, 'rgba(70,46,22,0)'); v.addColorStop(1, 'rgba(58,36,16,.5)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
});
export const photos = (P) => make(1536, 876, (g, w, h) => {
  g.fillStyle = '#4a2417'; g.fillRect(52, 40, 1432, 796); for (const [x, a, b] of [[64, '#ece2ca', '#bfae88'], [768, '#bfae88', '#ece2ca']]) { const v = g.createLinearGradient(x, 0, x + 704, 0); v.addColorStop(0, a); v.addColorStop(a > b ? 0.86 : 0.14, '#ece2ca'); v.addColorStop(1, b); g.fillStyle = v; g.fillRect(x, 52, 704, 772); }
  MAPS.filter((m) => !m.op).forEach((m, i) => paper(g, 116 + (i % 3) * 206, 184 + ((i / 3) | 0) * 316, 188, 224, (spot(i + 2) - 0.5) * 0.04, '#f2ead4', () => { cover(g, P[m.id], 10, 12, 168, 150); g.fillStyle = INK; g.textAlign = 'left'; fit(g, m.name, 12, 196, 166, 27, SANS, '600'); })); g.fillStyle = INK; g.textAlign = 'left'; fit(g, '1944', 116, 160, 300, 62, SANS); fit(g, say('Today'), 116, 478, 300, 62, SANS);
  g.fillStyle = RED; g.fillRect(98, 14, 122, 58); g.fillStyle = '#7c4a2c'; g.fillRect(232, 14, 160, 50); g.fillStyle = INK; fit(g, say('War room'), 822, 212, 560, 66, SANS); g.fillStyle = 'rgba(43,39,35,.6)'; for (let i = 0; i < 11; i++) g.fillRect(822, 256 + i * 34, 560 * (0.55 + spot(i) * 0.45), 5); g.fillStyle = RED; g.fillRect(822, 690, 600, 76);
});
export const papers = (P) => make(1340, 800, (g) => {
  g.textAlign = 'left'; const sheet = (x, y, w, h, t, title, n, tone) => paper(g, x, y, w, h, t, tone, () => { g.fillStyle = RED; fit(g, title, 18, 50, w - 36, 30, SANS, '600'); g.fillStyle = 'rgba(43,39,35,.62)'; for (let i = 0; i < n; i++) g.fillRect(18, 70 + i * 22, (w - 40) * (0.5 + spot(i + x) * 0.5), 4); });
  sheet(30, 34, 290, 440, -0.02, 'What pays', 15); paper(g, 44, 500, 260, 250, 0.03, '#e6dcc6', () => cover(g, P.fjord, 12, 20, 236, 180)); MAPS.forEach((m, i) => sheet(344 + (i % 4) * 164, 40 + ((i / 4) | 0) * 372, 154, 342, (spot(i + 5) - 0.5) * 0.06, m.name, 11, i % 2 ? '#ddd2b6' : '#d3c6a6')); paper(g, 1010, 30, 300, 380, -0.012, '#ece2ca', (w) => { g.fillStyle = RED; g.textAlign = 'left'; fit(g, say('Orders of the day'), 20, 56, w - 40, 34, SANS, '600'); orders().forEach((q, i) => { const y = 88 + i * 92; g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(22, y, 24, 24); if (q.done) { g.strokeStyle = RED; g.lineWidth = 6; g.beginPath(); g.moveTo(24, y + 10); g.lineTo(34, y + 22); g.lineTo(54, y - 8); g.stroke(); } g.fillStyle = INK; g.font = `500 23px ${SANS}`; text(g, q.text, 64, y + 20, w - 86, 25, 3); }); });
  sheet(1016, 440, 290, 156, 0.02, 'Mastery', 3, '#cbbd9b');
});
export const newsreel = (P) => make(1060, 625, (g, w, h) => {
  g.fillStyle = '#e8dfca'; g.fillRect(0, 0, w, h); const [d, t] = NEWS[0], img = P[SLIDES[0].slice(5, -4)]; g.filter = 'grayscale(1) sepia(.4) contrast(1.1)'; cover(g, img, 0, 0, w, h); g.filter = 'none'; const s = g.createLinearGradient(0, h * 0.35, 0, h); s.addColorStop(0, 'rgba(24,20,16,0)'); s.addColorStop(1, 'rgba(24,20,16,.86)'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.fillStyle = '#f3ead4'; g.textAlign = 'center'; g.font = `500 30px ${SANS}`; g.fillText(d, w / 2, h - 118); fit(g, t, w / 2, h - 58, w - 120, 62, SANS, '600');
  const v = g.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62); v.addColorStop(0, 'rgba(20,14,8,0)'); v.addColorStop(1, 'rgba(20,14,8,.75)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
});
export const dossier = () => make(944, 576, (g, w, h) => {
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 14; g.fillStyle = '#a98f62'; g.fillRect(10, 14, w - 20, h - 28); g.shadowColor = 'transparent'; g.fillStyle = '#e2d7bd'; g.fillRect(34, 34, w / 2 - 50, h - 68); g.fillRect(w / 2 + 16, 34, w / 2 - 50, h - 68); g.restore(); const L = levelOf(total()); g.fillStyle = RED; g.textAlign = 'left'; fit(g, rankOf(L.level), 66, 120, w / 2 - 120, 60, SANS, '600'); g.fillStyle = INK; g.font = `30px ${TYPE}`; g.fillText(`Level ${L.level}`, 66, 176); g.fillStyle = 'rgba(43,39,35,.25)'; g.fillRect(66, 206, 330, 14); g.fillStyle = RED; g.fillRect(66, 206, 330 * (L.need ? L.have / L.need : 1), 14); g.fillStyle = 'rgba(43,39,35,.6)'; for (let i = 0; i < 9; i++) g.fillRect(66, 262 + i * 30, 330 * (0.5 + spot(i) * 0.5), 5);
  g.fillStyle = RED; g.font = `600 40px ${SANS}`; g.fillText(say('Medals'), w / 2 + 44, 92); mine().forEach((m, i) => { const x = w / 2 + 40 + (i % 6) * 62, y = 118 + ((i / 6) | 0) * 132; if (!ribbons || !m.n) { g.fillStyle = 'rgba(43,39,35,.13)'; g.fillRect(x + 18, y + 6, 22, 30); g.beginPath(); g.arc(x + 29, y + 52, 17, 0, 7); g.fill(); return; } const W = ribbons.width / 18, H = ribbons.height / 3; g.drawImage(ribbons, i * W, (m.grade - 1) * H, W, H, x, y, 60, 80); });
});
export { BATTLES, NAMES, text };
