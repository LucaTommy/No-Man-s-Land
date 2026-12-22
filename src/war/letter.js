import * as THREE from 'three';
import { clamp01, lerp } from '../math.js';
import { say } from '../lang.js';
import { GRADES } from '../honours.js';
import { dropMedal, makeMedal } from '../medal.js';
import { levelOf, rankOf } from '../rank.js';

// What a round brought you, as a letter from headquarters. You look up, it drifts down out of the sky, you catch it, open it and read it. It is
// a small scene of its own, drawn over the picture of the war with the same renderer. No counters that race and nothing that blinks.

const W = 1160, H = 1600, PW = 0.94, PH = PW * H / W, EW = 0.98, EH = 0.6, INK = '#2b2723', RED = '#9c2f22', TYPE = '"Courier New", Courier, monospace';
const ease = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); }, V = (x, y, z) => new THREE.Vector3(x, y, z), noise = (i) => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
const WAIT = 1.8, FALL = 3.6, HANG = 2.2;                       // seconds: the result alone, the way down, and how long it waits for your hand

const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, x: c.getContext('2d'), t }; };
/** Old paper: warm, a little uneven, darker towards the edges. */
const paper = (x, w, h, tone = '#e9dfc6') => { x.fillStyle = tone; x.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const r = (0.08 + noise(i) * 0.25) * w, a = noise(i + 60) * w, b = noise(i + 120) * h, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, i % 2 ? 'rgba(120,92,50,.05)' : 'rgba(255,250,235,.09)'); g.addColorStop(1, 'rgba(120,92,50,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } x.strokeStyle = 'rgba(110,84,46,.10)'; for (const l of [26, 14, 6]) { x.lineWidth = l; x.strokeRect(0, 0, w, h); } };

export class Letter {
  /** `sky()`: the colour at the horizon. `sleeve(team)`: the colour of your uniform. */
  constructor({ renderer, audio, sky, sleeve }) {
    Object.assign(this, { renderer, audio, sky, sleeve }); this.on = false; this.hint = document.querySelector('#letter'); this.scene = null;
    const act = (e) => { if (!this.on || this.t < 0 || !document.querySelector('#pause').hidden) return; if (e.type === 'keydown' && !['KeyE', 'Space', 'Enter'].includes(e.code)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) this.press(); };
    addEventListener('keydown', act, true); addEventListener('mousedown', act, true); addEventListener('touchstart', act, { capture: true, passive: false });
  }
  /** Built when the first letter is written. */
  build() {
    const S = this.scene = new THREE.Scene(), mat = (color, more) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...more }); this.cam = new THREE.PerspectiveCamera(40, 1, 0.05, 80); S.add(this.cam);
    S.add(new THREE.HemisphereLight('#fff6e4', '#8d8070', 2.3)); const sun = new THREE.DirectionalLight('#ffe9c4', 2.1); sun.position.set(-2.4, 3, 2.6); S.add(sun);
    this.back = sheet(512, 1024); this.air = new THREE.Mesh(new THREE.PlaneGeometry(74, 90), new THREE.MeshBasicMaterial({ map: this.back.t, transparent: true, depthWrite: false, toneMapped: false })); this.air.position.set(0, 12, -40); S.add(this.air);
    const dust = new THREE.BufferGeometry(), P = new Float32Array(90 * 3); for (let i = 0; i < 90; i++) P.set([(noise(i) - 0.5) * 9, noise(i + 200) * 8 - 3, -3 - noise(i + 400) * 6], i * 3); dust.setAttribute('position', new THREE.BufferAttribute(P, 3)); this.dust = new THREE.Points(dust, new THREE.PointsMaterial({ color: '#fff3da', size: 0.022, transparent: true, opacity: 0.4, depthWrite: false })); S.add(this.dust);

    // The envelope: front with stamp and address, back with a flap and a seal.
    const env = this.env = new THREE.Group(), kraft = mat('#cbb78e'), shape = (pts) => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))), x0 = EW / 2, y0 = EH / 2; S.add(env);
    this.face = sheet(980, 600); const front = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), new THREE.MeshLambertMaterial({ map: this.face.t })); front.position.z = 0.008; env.add(front);
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), kraft); rear.rotation.y = Math.PI; rear.position.z = 0; env.add(rear); const inside = new THREE.Mesh(new THREE.PlaneGeometry(EW, EH), mat('#8f7d5c')); inside.rotation.y = Math.PI; inside.position.z = -0.001; env.add(inside);
    for (const [pts, tone] of [[[[-x0, -y0], [-x0, y0], [0.03, -0.02]], '#c4af85'], [[[x0, y0], [x0, -y0], [-0.03, -0.02]], '#c4af85'], [[[-x0, -y0], [0, 0.07], [x0, -y0]], '#cfbb93']]) { const m = new THREE.Mesh(shape(pts), mat(tone, { side: THREE.DoubleSide })); m.position.z = -0.006 - (tone === '#cfbb93' ? 0.003 : 0); env.add(m); }
    this.flap = new THREE.Group(); this.flap.position.set(0, y0, -0.012); const f = new THREE.Mesh(shape([[-x0, 0], [0, -EH * 0.6], [x0, 0]]), mat('#d6c49d', { side: THREE.DoubleSide })); this.flap.add(f); const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.03, 11), mat('#8e2a20')); seal.rotation.x = Math.PI / 2; seal.position.set(0, -EH * 0.52, -0.008); this.flap.add(seal); env.add(this.flap);

    // The letter: three parts that fold.
    this.text = sheet(W, H); const page = this.page = new THREE.Group(), blank = sheet(256, 128); paper(blank.x, 256, 128, '#e2d7bc'); S.add(page); const third = PH / 3, lay = new THREE.MeshLambertMaterial({ map: this.text.t }), under = new THREE.MeshLambertMaterial({ map: blank.t });
    this.parts = [0, 1, 2].map((i) => { const g = new THREE.PlaneGeometry(PW, third), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setY(k, (2 - i + uv.getY(k)) / 3); const a = new THREE.Mesh(g, lay), b = new THREE.Mesh(new THREE.PlaneGeometry(PW, third), under); b.rotation.y = Math.PI; b.position.z = -0.0015; const o = new THREE.Group(), in_ = new THREE.Group(); in_.add(a, b); o.add(in_); if (i !== 1) { o.position.y = i ? -third / 2 : third / 2; in_.position.y = i ? -third / 2 : third / 2; } page.add(o); return o; });
    this.cloth = mat('#5b6048'); this.leather = mat('#6b4a30'); this.hands = [-1, 1].map((e) => this.hand(e)); S.add(...this.hands);
  }
  /** A gloved hand that holds something flat: thumb in front, fingers behind. `e`: -1 left, 1 right. */
  hand(e) {
    const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: '#59402b', flatShading: true }), rod = (a, b, r1, r2, m, n = 7) => { const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, d.length(), n), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(o); return o; }, ball = (p, r, m, s = [1, 1, 1]) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), m); o.position.copy(p); o.scale.set(...s); g.add(o); return o; }, L = this.leather;
    const palm = ball(V(e * 0.1, -0.09, -0.015), 0.1, L, [0.82, 1.05, 0.62]); palm.rotation.z = -e * 0.35;
    const A = V(e * 0.075, -0.075, 0.045), B = V(e * 0.015, 0.0, 0.052), C = V(-e * 0.05, 0.045, 0.03); rod(A, B, 0.04, 0.033, L); rod(B, C, 0.032, 0.026, L); ball(A, 0.041, L); ball(B, 0.0335, L); ball(C, 0.027, L);
    for (let i = 0; i < 4; i++) { const y = 0.035 - i * 0.052, a = V(e * 0.1, y - 0.03, -0.045), b = V(e * 0.0, y + 0.004, -0.06), c = V(-e * (0.085 - Math.abs(i - 1) * 0.012), y + 0.02, -0.03); rod(a, b, 0.029, 0.027, L); rod(b, c, 0.026, 0.021, L); ball(a, 0.03, L); ball(b, 0.027, L); ball(c, 0.0215, L); }
    const wrist = V(e * 0.16, -0.19, -0.02), elbow = V(e * 0.42, -0.86, 0.32); rod(V(e * 0.115, -0.12, -0.015), wrist, 0.07, 0.062, L); rod(wrist, wrist.clone().lerp(elbow, 0.13), 0.075, 0.084, dark, 9); rod(wrist.clone().lerp(elbow, 0.1), elbow, 0.088, 0.135, this.cloth, 9); rod(wrist.clone().lerp(elbow, 0.12), wrist.clone().lerp(elbow, 0.17), 0.098, 0.098, this.cloth, 9);
    return g;
  }

  /** `d`: { place, when, won, lines: [[name, number, xp]], was, now, team, name }. */
  open(d) {
    if (!this.scene) this.build(); this.d = d; this.on = true; this.t = -WAIT; this.caught = this.shut = null; this.rows = -1; this.d.sum = d.lines.reduce((n, l) => n + l[2], 0); this.a = levelOf(d.was); this.b = levelOf(d.now); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.said = new Set();
    this.cloth.color.set(this.sleeve(d.team)); this.box(d.medals || []); this.stars(); this.address(); this.write(0); this.place(0);
  }
  /** Medals come in a case that your right hand brings up beside the page. `L`: best first. */
  box(L) {
    if (this.chest) { this.scene.remove(this.chest); dropMedal(this.chest); this.chest = null; } this.read = null; this.aside = 0; L = L.slice(0, 3); if (!L.length) return;
    const n = L.length, w = n * 0.36 + 0.1, h = 0.68, g = this.chest = new THREE.Group(), mat = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true }), slab = (a, b, c, x, y, z, m, to = g) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), m); o.position.set(x, y, z); to.add(o); return o; }, hide = mat('#3b2a20'), edge = mat('#a8864a'), felt = mat('#7a2a38');
    slab(w, h, 0.02, 0, 0, -0.03, hide); slab(w - 0.03, h - 0.03, 0.01, 0, 0, -0.018, felt); for (const s of [-1, 1]) { slab(0.022, h, 0.085, s * (w / 2 - 0.011), 0, 0.005, hide); slab(w, 0.022, 0.085, 0, s * (h / 2 - 0.011), 0.005, hide); slab(0.008, h - 0.036, 0.006, s * (w / 2 - 0.024), 0, 0.046, edge); slab(w - 0.036, 0.008, 0.006, 0, s * (h / 2 - 0.024), 0.046, edge); }
    this.gems = L.map((m, i) => { const o = makeMedal(this.renderer, m.id, m.grade), p = new THREE.Group(); o.scale.setScalar(0.5); o.position.y = -0.29; p.add(o); p.position.set((i - (n - 1) / 2) * 0.36, 0.29, 0.012); g.add(p); return p; });
    // Inside the lid, on the satin, it says what they are for.
    const lid = this.lid = new THREE.Group(), K = 1300, S = sheet(Math.round((w - 0.05) * K), Math.round((h - 0.05) * K)), { x } = S, W1 = S.c.width / n, one = n === 1, wrap = (t, y, size, weight, line, most, color) => { x.font = `${weight} ${size}px "Barlow Condensed", "Arial Narrow", sans-serif`; x.fillStyle = color; const words = say(t).split(' '), out = []; let a = ''; for (const q of words) { const b = a ? `${a} ${q}` : q; if (a && x.measureText(b).width > W1 - 56) { out.push(a); a = q; } else a = b; } out.push(a); for (const q of out.slice(0, most)) { x.fillText(q, cx, y, W1 - 40); y += line; } return y; }; let cx = 0;
    paper(x, S.c.width, S.c.height, '#e6dcc4'); x.textAlign = 'center'; L.forEach((m, i) => { cx = W1 * (i + 0.5); let y = wrap(m.up ? GRADES[m.grade] : `${m.n} times`, one ? 210 : 220, one ? 52 : 66, 600, 60, 1, RED); y = wrap(m.name, y + 34, one ? 92 : 96, 600, one ? 92 : 92, 2, INK); wrap(m.how, y + 22, one ? 50 : 62, 500, one ? 58 : 66, 5, INK); });
    lid.position.set(0, h / 2, 0.052); slab(w, h, 0.02, 0, -h / 2, 0.012, hide, lid); slab(w * 0.34, 0.01, 0.004, 0, -h / 2, 0.024, edge, lid); slab(0.05, 0.04, 0.02, 0, -h + 0.02, 0.022, edge, lid); const satin = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.05, h - 0.05), new THREE.MeshLambertMaterial({ map: S.t })); satin.rotation.x = Math.PI; satin.position.set(0, -h / 2, -0.002); lid.add(satin); g.add(lid); g.wide = w; g.visible = false; this.scene.add(g);
  }
  close() { if (!this.on) return; this.on = false; this.say(null); document.body.classList.remove('letter'); }
  press() { if (this.caught === null) this.caught = Math.max(0, this.t); else if (this.t - this.caught > 1.2 && this.shut === null) { if (this.done) this.shut = this.t; else this.caught = this.t - 60; } }
  say(key, text) { if (this.key === key) return; this.key = key; this.hint.hidden = !key; if (key) { this.hint.querySelector('span').textContent = text; } }
  sound(name, o) { if (this.said.has(name)) return; this.said.add(name); this.audio.play(name, o); }

  // --- what is drawn on what ----------------------------------------------------------------------------------------------------------------
  /** The sky above you, in the light of the map. */
  stars() {
    const { x, t } = this.back, c = new THREE.Color(this.sky()), hsl = c.getHSL({}), css = (h, s, l) => `#${new THREE.Color().setHSL(h, s, l).getHexString()}`, g = x.createLinearGradient(0, 0, 0, 1024), L = Math.min(0.72, Math.max(0.2, hsl.l)); g.addColorStop(0, css(0.58, 0.22, L * 0.42)); g.addColorStop(0.55, css(hsl.h, hsl.s * 0.55, L * 0.75)); g.addColorStop(1, css(hsl.h, hsl.s * 0.8, L)); x.globalAlpha = 1; x.fillStyle = g; x.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 110; i++) { const band = i % 9, cx = noise(band + 3) * 512 + (noise(i + 9) - 0.5) * 210, cy = 160 + band * 88 + (noise(i + 80) - 0.5) * 44, r = 26 + noise(i + 30) * 62, q = x.createRadialGradient(cx, cy, 0, cx, cy, r); q.addColorStop(0, 'rgba(255,248,236,.085)'); q.addColorStop(1, 'rgba(255,248,236,0)'); x.fillStyle = q; x.fillRect(0, 0, 512, 1024); } t.needsUpdate = true;
  }
  address() {
    const { x, t } = this.face, d = this.d; paper(x, 980, 600, '#d3c096'); x.fillStyle = INK; x.textAlign = 'left'; x.font = `600 34px ${TYPE}`; x.fillText('FIELD POST', 56, 82); x.font = `400 40px ${TYPE}`; x.fillText(d.name, 330, 350); x.fillText(d.squad, 330, 408); x.fillText(d.place, 330, 466); x.strokeStyle = 'rgba(43,39,35,.5)'; x.lineWidth = 2; for (const y of [364, 422, 480]) { x.beginPath(); x.moveTo(330, y); x.lineTo(860, y); x.stroke(); }
    x.fillStyle = '#5f6b52'; x.fillRect(800, 50, 124, 152); x.strokeStyle = '#e9dfc6'; x.lineWidth = 7; x.strokeRect(811, 61, 102, 130); x.fillStyle = '#e9dfc6'; x.beginPath(); x.moveTo(862, 88); x.lineTo(890, 150); x.lineTo(834, 150); x.fill(); x.strokeStyle = 'rgba(43,39,35,.62)'; x.lineWidth = 4; for (const r of [62, 50]) { x.beginPath(); x.arc(770, 160, r, 0, 7); x.stroke(); } for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(560, 128 + i * 21); x.bezierCurveTo(600, 114 + i * 21, 650, 142 + i * 21, 706, 128 + i * 21); x.stroke(); } t.needsUpdate = true;
  }
  /** The page with its first `n` lines; after them the sum, then your rank. */
  write(n) {
    const { x, t } = this.text, d = this.d, L = d.lines, all = L.length, l = 104, r = W - 104; paper(x, W, H); x.textBaseline = 'alphabetic'; x.fillStyle = INK; const put = (s, a, y, size, w = 400, align = 'left', fit = 0) => { x.textAlign = align; x.font = `${w} ${size}px ${TYPE}`; if (fit) { const m = x.measureText(s).width; if (m > fit) x.font = `${w} ${size * fit / m}px ${TYPE}`; } x.fillText(s, a, y); }, rule = (y, k = 2) => { x.strokeStyle = 'rgba(43,39,35,.7)'; x.lineWidth = k; x.beginPath(); x.moveTo(l, y); x.lineTo(r, y); x.stroke(); };
    put('HEADQUARTERS', l, 138, 44, 700, 'left', 500); put(d.when, r, 138, 34, 700, 'right', 420); rule(164, 4); put(d.place, l, 262, 62, 700, 'left', r - l); put(d.won, l, 326, 40, 700, 'left', r - l); put('Your service in this battle:', l, 430, 36, 700, 'left', r - l);
    const step = Math.min(62, 620 / Math.max(1, all)), y0 = 500; L.slice(0, n).forEach(([name, many, xp], i) => { const y = y0 + i * step; put(name, l, y, 36, 700, 'left', many ? 610 : 800); if (many) put(`× ${many}`, 800, y, 36, 700, 'left'); put(String(xp), r, y, 36, 700, 'right'); });
    if (n > all) { const y = 1160; rule(y - 52); put('Experience', l, y, 42, 700); put(String(d.sum), r, y, 42, 700, 'right'); }
    if (n > all + 1) {
      const up = this.b.level > this.a.level, B = this.b, y = 1286, k = B.need ? B.have / B.need : 1; put(rankOf(B.level), l, y, 46, 700, 'left', 620); put(`Level ${B.level}`, r, y, 40, 700, 'right', 330); x.strokeStyle = INK; x.lineWidth = 3; x.strokeRect(l, y + 30, r - l, 26); x.fillStyle = INK; for (let a = 0; a < (r - l - 8) * k; a += 9) x.fillRect(l + 5 + a, y + 35, 5, 16);      // filled in by hand, stroke after stroke
      put(B.need ? `${B.need - B.have} more for level ${B.level + 1}` : 'The highest rank there is', l, y + 104, 32, 700, 'left', r - l); if (d.crates || d.all) { x.fillStyle = INK; const s = d.all ? 'Every crate is open. The collection is yours' : d.crates === 1 ? 'A crate is waiting for you at headquarters' : `${d.crates} crates are waiting for you at headquarters`, cy = y + 196; x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(l, cy - 40, 66, 48); x.beginPath(); x.moveTo(l, cy - 24); x.lineTo(l + 66, cy - 24); x.moveTo(l + 22, cy - 40); x.lineTo(l + 22, cy + 8); x.moveTo(l + 44, cy - 40); x.lineTo(l + 44, cy + 8); x.stroke(); put(s, l + 92, cy, 34, 700, 'left', r - l - 92); } if (up && n > all + 2) this.stamp(rankOf(B.level) !== rankOf(this.a.level) ? 'PROMOTED' : `LEVEL ${B.level}`);
    } t.needsUpdate = true;
  }
  stamp(s) { const { x } = this.text; x.save(); x.translate(W - 330, 330); x.rotate(-0.16); x.globalAlpha = 0.82; x.strokeStyle = x.fillStyle = RED; x.textAlign = 'center'; x.font = `700 58px ${TYPE}`; const w = Math.min(430, x.measureText(s).width + 56); x.lineWidth = 7; x.strokeRect(-w / 2, -54, w, 88); x.lineWidth = 2; x.strokeRect(-w / 2 + 10, -44, w - 20, 68); x.fillText(s, 0, 9, w - 40); x.restore(); }

  // --- the movement ---------------------------------------------------------------------------------------------------------------------------
  /** `left`: seconds until the next round. */
  update(dt, left) {
    if (!this.on) return; this.t += dt; if (this.calm && this.caught === null && this.t > 0) this.caught = this.t - 60; if (this.t < 0) return; document.body.classList.add('letter');
    if (this.caught === null && this.t > FALL + HANG) this.caught = this.t; if (left < 5 && this.shut === null) { this.caught ??= this.t; this.shut = this.t; }
    this.place(dt); if (this.shut !== null && this.t - this.shut > 0.7) this.close();
  }
  place(dt) {
    const T = Math.max(0, this.t), c = this.caught, u = c === null ? -1 : T - c, k = clamp01(T / FALL), out = this.shut === null ? 0 : ease((T - this.shut) / 0.65), loose = 1 - ease(k), env = this.env, page = this.page;
    this.air.material.opacity = Math.min(ease(T / 0.7), 1 - out); this.dust.material.opacity = 0.4 * this.air.material.opacity; this.dust.position.set(Math.sin(T * 0.3) * 0.3, -T * 0.05, 0); this.cam.rotation.x = lerp(0.42, 0, ease((T - 0.6) / (FALL - 0.6))) + Math.sin(T * 1.1) * 0.004; this.cam.rotation.z = Math.sin(T * 0.7) * 0.004; if (T > 0.1) this.sound('letter_fall', { vol: 0.8 });
    // Down like a leaf: from side to side, always turning, slower and slower.
    const s = Math.sin(T * 2.1), q = Math.cos(T * 2.1); if (u < 0 || !this.held) { env.position.set(0.12 + s * (0.12 + 0.75 * loose), lerp(-0.02, 3.3, (1 - k) ** 1.25) + Math.abs(q) * 0.1 * (0.3 + loose), lerp(-2.2, -4.6, 1 - ease(k))); env.rotation.set(-0.25 + q * 0.4 * (0.25 + loose), Math.PI * 2 * ease(k * 1.02) + s * 0.25, -s * (0.1 + 0.42 * loose)); if (u >= 0) this.held = { p: env.position.clone(), r: env.rotation.clone() }; }
    if (u < 0) this.held = null; this.done = false; const [left, right] = this.hands; env.visible = page.visible = left.visible = right.visible = true; page.visible = u > 1.5; left.visible = right.visible = u >= 0; for (const h of this.hands) h.rotation.set(0, 0, 0);
    if (u < 0) { env.visible = this.t >= 0; this.say(k > 0.45 ? 'take' : null, 'Take the letter'); return; }
    // The hand comes up, closes around it and brings it in front of you, back side first.
    const reach = ease(u / 0.42), turn = ease((u - 0.42) / 0.75), slide = ease((u - 1.5) / 0.7), away = ease((u - 2.15) / 0.55), H0 = this.held; if (reach >= 1) this.sound('letter_grab');
    env.position.lerpVectors(H0.p, V(0, -0.12, -1.75), turn); env.rotation.set(lerp(H0.r.x, -0.12, turn), lerp(H0.r.y, Math.PI, turn), lerp(H0.r.z, 0, turn)); if (u > 1.15) this.sound('letter_open'); this.flap.rotation.x = lerp(0, 2.75, ease((u - 1.1) / 0.45)); env.position.y -= away * 1.5; env.position.x -= away * 0.5; env.rotation.z += away * 0.5; env.visible = away < 1;
    const far = Math.max(1, 0.8 / this.cam.aspect), Z = -2.02 * far; page.position.set(-(this.aside || 0), lerp(-0.1, 0.0, slide) + slide * (1 - away) * 0.34 - out * 2, lerp(-1.77, Z, away)); page.rotation.set(-0.05 + Math.sin(T * 1.3) * 0.006, Math.sin(T * 0.9) * 0.012, out * 0.12); const un = ease((u - 2.5) / 0.6), un2 = ease((u - 2.75) / 0.6); this.parts[0].rotation.x = lerp(3.08, 0.05, un); this.parts[2].rotation.x = lerp(-3.02, -0.06, un2); this.parts[2].position.z = lerp(0.004, 0, un2); this.parts[0].position.z = lerp(0.008, 0, un);
    // Hands: on the envelope first, then on the lower corners of the page.
    const hold = (h, e) => { const a = V(e * (EW / 2 - 0.02), -0.1, 0.02), up = V(e * 0.5, -1.5, -1.5), b = env.position.clone().add(a.applyEuler(new THREE.Euler(0, 0, env.rotation.z * (turn < 1 ? 1 : 0)))), cc = V(e * (PW / 2 - 0.012), lerp(-0.12, -PH / 2 + 0.12, un2), 0.012).add(page.position); if (away > 0) b.set(e * (EW / 2 - 0.02), -0.22, -1.73); h.position.lerpVectors(up, b, e > 0 ? reach : turn).lerp(cc, away); h.rotation.z = (1 - (e > 0 ? reach : turn)) * -e * 0.4 + page.rotation.z; }; hold(left, -1); hold(right, 1);
    // Then it is read: line after line, as a typewriter wrote it.
    const n = Math.max(0, Math.floor((u - 3.1) / 0.24)), last = this.d.lines.length + 3; if (n !== this.rows && this.rows !== last) { this.rows = Math.min(n, last); this.write(this.rows); if (this.rows === last && this.b.level > this.a.level) { this.sound('letter_stamp'); this.sound('rank_up'); } } this.done = this.rows === last; if (this.chest) this.bring(T, out); this.say(this.shut === null && this.done ? 'away' : null, 'Put it away');
  }
  /** The right hand lets go of the page, comes back with the case and it opens. */
  bring(T, out) {
    if (!this.done) { this.chest.visible = false; return; } this.read ??= T + 0.35; const u = T - this.read, C = this.chest, hand = this.hands[1], A = this.cam.aspect, wide = A > 1.32, Z = -1.96, halfW = Math.tan(20 * Math.PI / 180) * 1.96 * A, full = wide ? Math.min(0.2, Math.max(0, halfW - PW / 2 - 0.12)) : 0, room = wide ? halfW - PW / 2 * 0.97 - 0.07 + full : halfW * 1.9, s = Math.min(0.88, room / C.wide), X = wide ? PW / 2 - full + 0.01 + room / 2 : 0, go = ease(u / 0.4), up = ease((u - 0.42) / 0.7), open = ease((u - 1.15) / 0.7); this.done = u > 1.5; C.visible = u > 0.4; this.aside = full * ease(u / 0.8);
    const y = lerp(-1.45, (wide ? -0.32 : -0.42) * (0.5 + s / 2), up) - out * 1.8; C.scale.setScalar(s); C.position.set(X, y, Z); C.rotation.set(-0.06 + Math.sin(T * 1.2) * 0.008, (wide ? -0.1 : 0) + Math.sin(T * 0.8) * 0.014, -out * 0.1); this.lid.rotation.x = -open * 2.98; if (open > 0) this.sound('letter_case');
    // They hang loose: they swing out when the lid goes up, and catch the light.
    const loose = Math.exp(-Math.max(0, u - 1.2) * 0.9); this.gems.forEach((g, i) => { g.rotation.z = Math.sin(u * 5.2 + i) * 0.13 * loose * open; g.rotation.y = Math.sin(T * 0.9 + i * 0.8) * 0.34 * open; g.position.z = 0.012 + open * 0.05; });
    const low = V(0.75, -1.55, -1.6), at = V(X + C.wide * s / 2 - 0.01, y - 0.34 * s - 0.035, Z + 0.05); if (u < 0.42) hand.position.lerp(low, go); else hand.position.lerpVectors(low, at, up); hand.rotation.z = (1 - up) * -0.3;
  }
  render(r) {
    if (!this.on || this.t < 0) return; const c = r.getSize(new THREE.Vector2()), auto = r.autoClear, target = r.getRenderTarget(); this.cam.aspect = c.x / c.y; this.cam.updateProjectionMatrix(); r.setRenderTarget(null); r.autoClear = false; r.clearDepth(); r.render(this.scene, this.cam); r.autoClear = auto; r.setRenderTarget(target);
  }
}
