import { pick } from './math.js';

// Music is made of short pieces that belong together ("music_lobby_old", "music_lobby_old2"...). One flows over into the next, never the same
// twice running, for as long as it is wanted. Each piece is fetched when its turn comes. `norm` brings every recording to the loudness of its kind.

const OVER = { music_last_minutes: 0.7, music_loading: 2 };       // seconds two pieces overlap; drums less than strings
const near = (g, v, t, T) => { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(v, t + T); };
export class Music {
  constructor(files, norm) { Object.assign(this, { files, norm }); this.vol = 1; this.name = null; this.cur = null; this.once = null; this.last = {}; this.turn = 0; }
  attach(ctx, to) { this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = this.vol; this.out.connect(to); setInterval(() => this.more(), 300); }
  level(v) { this.vol = v; if (this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  async get(ev) { const all = this.files[ev]; if (!all?.length) return null; const url = (this.last[ev] = pick(all.length > 1 ? all.filter((u) => u !== this.last[ev]) : all)); return this.norm(await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer()), ev); }
  piece(c, at, fade) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = c.b; s.connect(g).connect(this.out); g.gain.setValueAtTime(fade ? 0 : c.gain, at); if (fade) g.gain.linearRampToValueAtTime(c.gain, at + fade); s.start(at); return { s, g, end: at + c.b.duration }; }
  drop(p, T) { if (!p) return; const t = this.ctx.currentTime; near(p.g, 0, t, T); try { p.s.stop(t + T + 0.05); } catch { /* it had ended */ } }
  /** From now on this kind of music, or none (null). Asking again for the same changes nothing. */
  want(name, fade = 1.5) { if (this.name === name) return; this.name = name; this.turn++; this.busy = false; if (this.ctx) { this.drop(this.cur, fade); if (name) this.quiet(fade); } this.cur = null; this.more(); }
  async more() {
    const { name, turn } = this; if (!name || this.busy || this.ctx?.state !== 'running') return; const X = OVER[name] ?? 3; if (this.cur && this.cur.end - this.ctx.currentTime > X + 3) return;
    this.busy = true; const c = await this.get(name).catch(() => null); if (turn !== this.turn) return; if (!c) { this.name = null; this.busy = false; return; }
    const old = this.cur, now = this.ctx.currentTime, at = old ? Math.max(now, old.end - X) : now; this.cur = this.piece(c, at, old ? X : 1.2); if (old) { old.g.gain.setValueAtTime(old.g.gain.value, at); old.g.gain.linearRampToValueAtTime(0, at + X); } this.busy = false;
  }
  /** One piece that plays once: a round won or lost. */
  async sting(ev) { this.want(null, 1); if (this.ctx?.state !== 'running') return; const turn = this.turn, c = await this.get(ev).catch(() => null); if (!c || turn !== this.turn) return; this.quiet(0.5); this.once = this.piece(c, this.ctx.currentTime, 0); }
  quiet(fade = 2) { this.drop(this.once, fade); this.once = null; }
}
