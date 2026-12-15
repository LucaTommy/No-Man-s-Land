import { clamp01, pick, rand } from './math.js';

const SETS = ['footstep_concrete', 'impactMetal_light', 'impactMetal_medium', 'impactPlate_light', 'impactWood_medium', 'impactSoft_medium', 'impactSoft_heavy', 'impactGeneric_light', 'impactTin_medium', 'impactPunch_medium', 'impactPlank_medium'];

/** Kenney foley for mechanics and impacts. The asset packs hold no realistic gunfire, so shots are synthesised per weapon. */
export class AudioBus {
  constructor() { this.buf = {}; this.shots = {}; this.raw = {}; this.volume = 0.8; this.listener = { pos: null, right: null }; }

  async load() {
    const jobs = [];
    const get = (set, f) => jobs.push(fetch(`sfx/${f}.ogg`).then((r) => r.arrayBuffer()).then((b) => (this.raw[set] = this.raw[set] || []).push(b)));
    for (const s of SETS) for (let i = 0; i < 5; i++) get(s, `${s}_00${i}`);
    get('bell', 'impactBell_heavy_000'); get('bell', 'impactBell_heavy_002');
    for (const i of [1, 3, 5]) get('woosh', `woosh${i}`);
    await Promise.all(jobs);
  }

  /** Needs a user gesture. */
  async start(weapons) {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    this.out = ctx.createGain(); this.out.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16;
    this.out.connect(comp).connect(ctx.destination);
    for (const w of weapons) this.shots[w.id] = [0, 1, 2].map(() => this.buffer(synthShot(w.snd, ctx.sampleRate), ctx));
    this.shots.boom = [this.buffer(synthShot({ crack: 0.7, cut: 1500, body: 0.55, sub: 36, subAmp: 1.6, tail: 1.2, tailLen: 2.8 }, ctx.sampleRate), ctx)];
    this.shots.rocket = [this.buffer(synthRocket(ctx.sampleRate), ctx)];
    this.shots.tick = [this.buffer(synthTick(ctx.sampleRate, 1900), ctx)]; this.shots.tickCrit = [this.buffer(synthTick(ctx.sampleRate, 2700), ctx)];
    for (const k in this.raw) this.buf[k] = await Promise.all(this.raw[k].map((b) => ctx.decodeAudioData(b.slice(0))));
  }

  buffer(data, ctx) { const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.copyToChannel(data, 0); return b; }

  emit(b, { vol = 1, rate = 1, at = null, delay = 0 } = {}) {
    if (!b || !this.ctx || this.ctx.state !== 'running') return;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.35 + 0.65 * (this.slow ?? 1));
    const g = this.ctx.createGain(); let v = vol, pan = 0, dl = delay;
    if (at && this.listener.pos) {
      const dx = at.x - this.listener.pos.x, dy = at.y - this.listener.pos.y, dz = at.z - this.listener.pos.z, d = Math.hypot(dx, dy, dz);
      v *= 1 / (1 + d * 0.09); pan = d > 0.5 ? ((dx * this.listener.right.x + dz * this.listener.right.z) / d) * 0.7 : 0; dl += d / 343;
    }
    g.gain.value = v; s.connect(g);
    if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out);
    s.start(this.ctx.currentTime + dl);
  }
  play(set, o) { const l = this.buf[set]; if (l) this.emit(pick(l), o); }
  shot(id) { this.emit(pick(this.shots[id] || []), { vol: 0.85, rate: rand(0.97, 1.03) }); }
  synth(id, o) { this.emit((this.shots[id] || [])[0], o); }
  rocket() { this.synth('rocket', { vol: 0.55 }); }

  mech(ev) {
    const M = (set, vol, rate, delay) => this.play(set, { vol, rate: rate * rand(0.96, 1.04), delay });
    switch (ev) {
      case 'click': M('impactMetal_light', 0.22, 2.2); break;
      case 'magout': M('impactPlate_light', 0.34, 1.5); M('impactGeneric_light', 0.2, 1.4, 0.03); break;
      case 'dropmag': M('impactPlate_light', 0.3, 1.7); break;
      case 'magin': M('impactPlate_light', 0.5, 1.15); M('impactMetal_light', 0.35, 1.5, 0.045); break;
      case 'rackback': M('impactMetal_medium', 0.26, 1.9); M('impactPlate_light', 0.28, 1.9, 0.03); break;
      case 'rackfwd': M('impactMetal_medium', 0.36, 1.5); M('impactMetal_light', 0.35, 1.35, 0.018); break;
      case 'slap': M('impactMetal_medium', 0.5, 1.25); M('impactPlate_light', 0.4, 1.2); break;
      case 'shellin': M('impactPlate_light', 0.32, 1.9); M('impactMetal_light', 0.22, 1.7, 0.05); break;
      case 'dry': M('impactMetal_light', 0.4, 2.6); break;
      case 'raise': M('impactGeneric_light', 0.22, 1.1); M('impactPlate_light', 0.16, 1.5, 0.1); break;
      case 'dumpbrass': for (let i = 0; i < 4; i++) M('impactMetal_light', 0.12, 2.3, i * 0.02); break;
    }
  }
}

/** Layered gunshot: supersonic crack, filtered blast body, sub thump, then an outdoor tail with slap echoes. */
function synthShot(p, sr) {
  const len = Math.floor(sr * (0.25 + p.tailLen * 1.3)), out = new Float32Array(len), det = rand(0.94, 1.06);
  let l1 = 0, l2 = 0, hp = 0, prev = 0, t1 = 0, t2 = 0, ph = 0;
  const k = (f) => 1 - Math.exp((-2 * Math.PI * f) / sr);
  const echoes = [0.061, 0.103, 0.187].map((e) => Math.floor(e * rand(0.9, 1.1) * sr));
  for (let i = 0; i < len; i++) {
    const t = i / sr, n = Math.random() * 2 - 1;
    hp = 0.82 * (hp + n - prev); prev = n;
    const crack = hp * Math.exp(-t / 0.0035) * 1.5 * p.crack;
    const cut = k(Math.max(220, p.cut * det * Math.exp(-t / (p.body * 1.4)))); l1 += (n - l1) * cut; l2 += (l1 - l2) * cut;
    const body = l2 * 3.6 * Math.exp(-t / p.body) * Math.min(1, t / 0.0006);
    ph += (2 * Math.PI * (p.sub * (0.55 + 0.9 * Math.exp(-t / 0.028)))) / sr;
    const sub = Math.sin(ph) * Math.exp(-t / (0.055 + p.body * 0.5)) * p.subAmp;
    const tc = k(900 * Math.exp(-t / (p.tailLen * 0.7)) + 140); t1 += (n - t1) * tc; t2 += (t1 - t2) * tc;
    const tail = t2 * 2.6 * p.tail * Math.exp(-t / (p.tailLen * 0.32)) * clamp01(t / 0.03);
    out[i] += crack + body + sub + tail;
  }
  const dry = out.slice();
  echoes.forEach((e, j) => { let lp = 0; const c = k(1500 - j * 400); for (let i = e; i < len; i++) { lp += (dry[i - e] - lp) * c; out[i] += lp * (0.2 - j * 0.045) * (0.5 + p.tail); } });
  let peak = 0; for (let i = 0; i < len; i++) { out[i] = Math.tanh(out[i] * 1.35); peak = Math.max(peak, Math.abs(out[i])); }
  const fade = Math.floor(sr * 0.05); for (let i = 0; i < len; i++) out[i] *= (0.92 / peak) * Math.min(1, (len - i) / fade);
  return out;
}
function synthRocket(sr) {
  const len = Math.floor(sr * 1.5), o = new Float32Array(len); let a = 0, b = 0;
  for (let i = 0; i < len; i++) { const t = i / sr, n = Math.random() * 2 - 1, c = 1 - Math.exp((-2 * Math.PI * (2600 * Math.exp(-t * 1.6) + 250)) / sr); a += (n - a) * c; b += (a - b) * c; o[i] = Math.tanh(b * 3.4) * Math.min(1, t / 0.03) * Math.exp(-t * 2.2) * (0.8 + 0.2 * Math.sin(t * 190)); }
  return o;
}
function synthTick(sr, f) { const len = Math.floor(sr * 0.07), o = new Float32Array(len); for (let i = 0; i < len; i++) { const t = i / sr; o[i] = (Math.sin(2 * Math.PI * f * t) * 0.6 + (Math.random() - 0.5) * 0.5 * Math.exp(-t * 900)) * Math.exp(-t * 85); } return o; }
