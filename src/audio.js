import { pick, rand, clamp } from './math.js';

// Your own recordings. Drop files into /sounds, in any subfolder, named after the events in SOUNDS.md ("m4a1_shot_1.mp3", "explosion_2.wav"...)
// and they replace the stand-ins below. A trailing _number marks variations that are picked at random.
const CUSTOM = import.meta.glob('/sounds/**/*.{mp3,wav,ogg,m4a,flac}', { query: '?url', import: 'default', eager: true });

const K = (name, n, from = 0) => [...Array(n)].map((_, i) => `${name}_00${i + from}`);
const FILES = {
  step: K('footstep_concrete', 5), metalL: K('impactMetal_light', 5), metalM: K('impactMetal_medium', 5), plate: K('impactPlate_light', 5), generic: K('impactGeneric_light', 5), tin: K('impactTin_medium', 5),
  wood: K('impactWood_medium', 5), softM: K('impactSoft_medium', 5), softH: K('impactSoft_heavy', 5), punch: K('impactPunch_medium', 5), glass: K('impactGlass_heavy', 3), bell: ['impactBell_heavy_000'],
  woosh: ['woosh1', 'woosh3', 'woosh5'], cloth: ['cloth1', 'cloth2', 'cloth3'], click: ['metalClick'], tick: ['tick_001', 'tick_002'],
  crack: ['explosionCrunch_002'], bang: ['explosionCrunch_000'], boom: ['explosionCrunch_001', 'explosionCrunch_003'], low: ['lowFrequency_explosion_001'], thrust: ['thrusterFire_000'],
};

/** Kenney stand-ins: event -> layers of [file set, volume, pitch, delay]. Recorded samples only; nothing is synthesised. */
const gun = (v, r, body = 0) => [['crack', v, r], ...(body ? [['bang', body, r * 0.8]] : [])];
const STAND_IN = {
  m4a1_shot: gun(0.34, 2.1), akm_shot: gun(0.38, 1.75, 0.12), mp5_shot: gun(0.26, 2.6), m1911_shot: gun(0.32, 2.2), deagle_shot: gun(0.42, 1.6, 0.2), python_shot: gun(0.4, 1.75, 0.15),
  remington870_shot: gun(0.42, 1.35, 0.35), coach_shot: gun(0.45, 1.2, 0.42), winchester_shot: gun(0.4, 1.65, 0.16), awm_shot: gun(0.5, 1.1, 0.45), m249_shot: gun(0.34, 1.95, 0.08), rpg_launch: [['thrust', 0.5, 1.2], ['bang', 0.35, 0.9]],
  mag_out: [['plate', 0.3, 1.6], ['generic', 0.18, 1.4, 0.03]], mag_in: [['plate', 0.45, 1.15], ['metalL', 0.32, 1.5, 0.045]], bolt_back: [['metalM', 0.24, 1.9], ['plate', 0.24, 1.9, 0.03]], bolt_forward: [['metalM', 0.33, 1.5], ['metalL', 0.32, 1.35, 0.018]],
  bolt_slap: [['metalM', 0.45, 1.25], ['plate', 0.36, 1.2]], shell_insert: [['plate', 0.3, 1.9], ['metalL', 0.2, 1.7, 0.05]], latch: [['metalL', 0.2, 2.2]], dry_fire: [['click', 0.5, 1.2]], weapon_swap: [['cloth', 0.35, 1.1], ['plate', 0.14, 1.5, 0.14]],
  shell_drop: [['metalL', 0.11, 2.3]], shotgun_shell_drop: [['generic', 0.12, 1.5]], mag_drop: [['plate', 0.3, 0.9]], footstep: [['step', 1, 1]],
  explosion: [['boom', 0.95, 0.85], ['low', 0.6, 0.9]], grenade_pin: [['click', 0.45, 1.5]], throw: [['woosh', 0.3, 1.1]], grenade_bounce: [['metalM', 0.3, 1.3]], smoke_pop: [['thrust', 0.3, 1.7]], stun_bang: [['crack', 0.8, 0.95], ['bell', 0.4, 1.9]],
  molotov_break: [['glass', 0.6, 1], ['thrust', 0.35, 0.8]], impact_concrete: [['generic', 0.3, 0.85]], impact_metal: [['tin', 0.28, 1.2]], impact_wood: [['wood', 0.3, 1.1]], impact_body: [['softM', 0.5, 1.05], ['punch', 0.28, 1]], bullet_whiz: [['woosh', 0.16, 2.2]],
  hit_marker: [['tick', 0.3, 1.2]], headshot: [['tick', 0.4, 1.7], ['metalL', 0.16, 2]], hurt: [['punch', 0.6, 0.9]], death: [['softH', 0.5, 0.9]], heal: [['cloth', 0.5, 0.9]], pickup: [['click', 0.4, 0.9]], wave_start: [['bell', 0.2, 0.7]], wave_clear: [['bell', 0.25, 1.2]], enemy_alert: [],
};
export const SHOT = { rifle_m4a1_sopmod: 'm4a1_shot', rifle_ak47_akm: 'akm_shot', smg_hk_mp5a3: 'mp5_shot', pistol_m1911a1: 'm1911_shot', pistol_desert_eagle_50: 'deagle_shot', rev_colt_python_357: 'python_shot', sg_remington_870_tact: 'remington870_shot', sg_coach_sawed_off: 'coach_shot', west_winchester_1873: 'winchester_shot', sniper_ai_awm: 'awm_shot', lmg_m249_saw: 'm249_shot', lnch_rpg7: 'rpg_launch' };
const MECH = { click: 'latch', magout: 'mag_out', dropmag: 'mag_out', magin: 'mag_in', rackback: 'bolt_back', rackfwd: 'bolt_forward', slap: 'bolt_slap', shellin: 'shell_insert', dry: 'dry_fire' };

// How loud each kind of recording should end up (RMS of its loudest 50 ms), whatever level the file was made at.
const LEVEL = { akm_shot: 0.3, m4a1_shot: 0.27, mp5_shot: 0.22, m249_shot: 0.26, m1911_shot: 0.26, deagle_shot: 0.33, python_shot: 0.31, remington870_shot: 0.33, coach_shot: 0.35, winchester_shot: 0.3, awm_shot: 0.36, rpg_launch: 0.33, explosion: 0.42, stun_bang: 0.36, molotov_break: 0.22, smoke_pop: 0.16, grenade_pin: 0.07, throw: 0.08, grenade_bounce: 0.1, shell_drop: 0.03, shotgun_shell_drop: 0.03, mag_drop: 0.06, latch: 0.05, dry_fire: 0.07, weapon_swap: 0.06, footstep: 0.2, impact_concrete: 0.08, impact_metal: 0.1, impact_body: 0.12, bullet_whiz: 0.09, hit_marker: 0.06, headshot: 0.1, hurt: 0.14, death: 0.16, enemy_alert: 0.16, heal: 0.1, pickup: 0.1, wave_start: 0.16, wave_clear: 0.15 };
const HANDLING = /(mag_(out|in|drop)|bolt_\w+|shell_insert|latch|dry_fire|weapon_swap|grenade_pin|throw)$/;

/** Finds the useful part of a recording: skips the lead-in, isolates one shot when a gun file holds a burst, evens out the level. */
function trim(b, ev) {
  const c = b.getChannelData(0), n = Math.round(b.sampleRate * 0.005), N = Math.floor(c.length / n), e = new Float32Array(N), q = new Float32Array(N);
  for (let i = 0; i < N; i++) { let m = 0, s = 0; for (let j = i * n; j < (i + 1) * n; j++) { const a = Math.abs(c[j]); if (a > m) m = a; s += a * a; } e[i] = m; q[i] = s / n; }
  const pk = Math.max(...e); if (!(pk > 0.001)) return null; let end = N; while (end > 1 && e[end - 1] < pk * 0.02) end--;
  let hit = e.findIndex((v) => v > pk * 0.5), reach = HANDLING.test(ev) ? 8 : 16;
  if (/_shot$/.test(ev)) {                                    // four or more evenly loud attacks means a burst: keep the last, it has the natural tail
    const at = []; for (let i = 1; i < N; i++) if (e[i] > pk * 0.5 && i - (at[at.length - 1] ?? -99) > 13 && e[i] > 2 * Math.min(...e.subarray(Math.max(0, i - 10), i))) at.push(i);
    if (at.length >= 4) { hit = at[at.length - 1]; reach = 1; }
  }
  let from = hit; while (from > 0 && hit - from < reach && e[from - 1] > pk * 0.06 && e[from - 1] <= e[from] * 1.6) from--; from = Math.max(0, from - 1);
  if (HANDLING.test(ev)) end = Math.min(end, from + (/latch|dry_fire/.test(ev) ? 36 : 100));
  let loud = 0; for (let i = from; i < end; i++) { let s = 0, k = 0; for (; k < 10 && i + k < end; k++) s += q[i + k]; loud = Math.max(loud, s / 10); }
  return { b, from: from * 0.005, dur: Math.max(0.06, (end - from) * 0.005 + 0.03), gain: Math.min(6, (LEVEL[ev.replace(/^[a-z0-9]+_(?=(mag|bolt|shell_insert|latch|dry))/, '')] ?? 0.09) / Math.sqrt(loud || 1)) };
}

export class AudioBus {
  constructor() { this.raw = {}; this.buf = {}; this.mine = {}; this.volume = 0.8; this.listener = { pos: null, right: null }; this.recent = {}; }

  async load() {
    const get = (bank, key, url) => fetch(url).then((r) => r.arrayBuffer()).then((b) => (bank[key] = bank[key] || []).push(b)).catch(() => {});
    const jobs = []; for (const k in FILES) for (const f of FILES[k]) jobs.push(get(this.raw, k, `sfx/${f}.ogg`));
    this.rawMine = {}; for (const p in CUSTOM) jobs.push(get(this.rawMine, p.split('/').pop().replace(/\.\w+$/, '').replace(/[_-]?\d+$/, '').toLowerCase(), CUSTOM[p]));
    await Promise.all(jobs);
  }

  /** Needs a user gesture. */
  async start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' })); this.out = ctx.createGain(); this.out.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.16; this.out.connect(comp).connect(ctx.destination);
    const decode = async (from, to) => { for (const k in from) to[k] = (await Promise.all(from[k].map((b) => ctx.decodeAudioData(b.slice(0)).catch(() => null)))).filter(Boolean); };
    await decode(this.raw, this.buf); await decode(this.rawMine, this.mine); for (const k in this.mine) this.mine[k] = this.mine[k].map((b) => trim(b, k)).filter(Boolean);
  }

  emit(b, { vol = 1, rate = 1, at = null, delay = 0, from = 0, dur = 0 } = {}) {
    if (!b || !this.ctx || this.ctx.state !== 'running') return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.playbackRate.value = clamp(rate * (0.35 + 0.65 * (this.slow ?? 1)), 0.1, 4); let v = vol, pan = 0;
    if (at && this.listener.pos) { const dx = at.x - this.listener.pos.x, dz = at.z - this.listener.pos.z, d = Math.hypot(dx, dz); v *= 1 / (1 + d * 0.1); pan = clamp((dx * this.listener.right.x + dz * this.listener.right.z) / 14, -0.75, 0.75); }
    g.gain.value = v; s.connect(g); if (pan) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(this.out); } else g.connect(this.out);
    const t = this.ctx.currentTime + delay; if (dur) { const r = s.playbackRate.value, e = dur / r; g.gain.setValueAtTime(v, t + e * 0.75); g.gain.linearRampToValueAtTime(0, t + e); s.start(t, from, dur); } else s.start(t);
  }

  /** Plays one event by name: your file when there is one, otherwise its stand-in. */
  play(ev, { vol = 1, at = null, rate = 1 } = {}) {
    const now = performance.now(); if (now - (this.recent[ev] || 0) < 12) return; this.recent[ev] = now;
    const own = this.mine[ev]; if (own?.length) { const c = pick(own), w = own.length > 2 ? 0.03 : 0.06; this.emit(c.b, { vol: vol * c.gain, at, rate: rate * rand(1 - w, 1 + w), from: c.from, dur: c.dur }); return; }
    for (const [set, v, r, delay] of STAND_IN[ev] || []) this.emit(this.buf[set] && pick(this.buf[set]), { vol: v * vol, rate: r * rate * rand(0.95, 1.05), at, delay });
  }
  shot(id, at) { this.play(SHOT[id], { at }); }
  /** Reload and action noises; "m4a1_mag_in" beats "mag_in" when you provide it. */
  mech(ev, id, at) { const n = MECH[ev]; if (!n) return; const own = `${(SHOT[id] || '').replace(/_(shot|launch)$/, '')}_${n}`; this.play(this.mine[own]?.length ? own : n, { at, vol: at ? 0.6 : 1 }); }
}
