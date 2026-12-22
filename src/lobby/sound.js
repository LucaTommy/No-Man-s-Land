import { prefs } from '../prefs.js';
import dusk from '../../sounds/Ambience/amb_dusk.mp3?url';
import storm from '../../sounds/Ambience/amb_storm.mp3?url';
import low from '../../sounds/New/explosion_low.mp3?url';
import low2 from '../../sounds/New/explosion_low3.mp3?url';
import latch from '../../sounds/Handling/latch.mp3?url';

// The quiet of a camp behind the front: wind, and guns far away. Only recordings the game already has. Browsers allow sound after the first click.
const FILES = { old: dusk, modern: storm, low, low2, latch, page: 'sfx/cloth2.ogg' };
export class Hush {
  constructor(era) { this.era = era; this.files = {}; const go = () => { removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); this.start(); }; addEventListener('pointerdown', go, true); addEventListener('keydown', go, true); addEventListener('prefs', () => this.level()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.c?.suspend(); else this.c?.resume(); }); }
  file(k) { return (this.files[k] ||= fetch(FILES[k]).then((r) => r.arrayBuffer()).then((b) => this.c.decodeAudioData(b)).catch(() => null)); }
  level() { if (!this.c) return; const t = this.c.currentTime; this.out.gain.setTargetAtTime(prefs.volume, t, 0.05); this.bed.gain.setTargetAtTime(prefs.ambience * 0.3, t, 0.4); }
  start() { const C = window.AudioContext; if (!C) return; try { this.c = new C(); } catch { return; } this.out = this.c.createGain(); this.out.gain.value = 0; this.out.connect(this.c.destination); this.bed = this.c.createGain(); this.bed.gain.value = 0; this.bed.connect(this.out); this.level(); this.place(this.era); const far = () => { setTimeout(far, 5000 + Math.random() * 12000); if (!document.hidden) this.play(Math.random() < 0.5 ? 'low' : 'low2', 0.1 + Math.random() * 0.14, 170 + Math.random() * 160, Math.random() * 1.4 - 0.7, prefs.ambience); }; setTimeout(far, 3000); }
  async place(era) { this.era = era; if (!this.c) return; const b = await this.file(era); if (!b || this.era !== era) return; const s = this.c.createBufferSource(), g = this.c.createGain(), t = this.c.currentTime; s.buffer = b; s.loop = true; g.gain.value = 0; g.gain.linearRampToValueAtTime(1, t + 2.5); s.connect(g).connect(this.bed); s.start(); if (this.was) { this.was.g.gain.setTargetAtTime(0, t, 0.6); this.was.s.stop(t + 4); } this.was = { s, g }; }
  async play(k, loud = 0.3, soft = 0, side = 0, by = 1) { if (!this.c) return; const b = await this.file(k); if (!b) return; const s = this.c.createBufferSource(), g = this.c.createGain(), p = this.c.createStereoPanner(); s.buffer = b; s.playbackRate.value = 0.94 + Math.random() * 0.12; g.gain.value = loud * by; p.pan.value = side; let n = s; if (soft) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = soft; n = s.connect(f); } n.connect(g).connect(p).connect(this.out); s.start(); }
}
