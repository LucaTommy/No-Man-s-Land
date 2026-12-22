import { AudioBus } from '../audio.js';
import { prefs } from '../prefs.js';
import { V } from '../stage/kit.js';

// What you hear in the headquarters: music, the fire, soldiers talking, rain on the tents, now and then a truck, a plane, guns far away. The same
// loudspeaker as in the war (audio.js), with its rules for loudness, distance and what comes first. Browsers allow sound after the first click.
const HALL = /^(ui_|lobby_(?!phone_ring)|camp_|crate_|explosion_low$|latch$)/, FIRE = V(-4.35, 0.5, -5), TALK = V(-3, 1, -6.4), side = (w, z) => V((Math.random() * 2 - 1) * w, 2, z);
const STATION = { map: 'lobby_map', guns: 'latch', board: 'ui_page', friends: 'lobby_phone_up', crates: 'latch', records: 'ui_page', news: 'lobby_projector', set: 'lobby_radio' };
export class Hush {
  constructor(era) {
    const A = (this.a = new AudioBus({ only: HALL })); A.listener.pos = V(); A.listener.right = V(1, 0, 0); this.place(era); this.level(); addEventListener('prefs', () => this.level());
    A.load().then(() => A.start()); A.open(); const go = () => A.open(); for (const e of ['pointerdown', 'keydown']) addEventListener(e, go, { capture: true, once: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) A.ctx?.suspend(); else A.ctx?.resume(); });
    const now = (f, a, b) => { const again = () => setTimeout(() => { if (!document.hidden) f(); again(); }, 1000 * (a + Math.random() * (b - a))); again(); };
    now(() => A.play('explosion_low', { at: side(150, -190), vol: this.by * (0.35 + Math.random() * 0.35), muffle: 170 + Math.random() * 160, near: 0.05 }), 5, 17); now(() => A.play(Math.random() < 0.5 ? 'camp_truck' : 'camp_plane', { at: side(45, -50), vol: this.by }), 25, 65);
  }
  level() { this.by = prefs.ambience / 0.8; this.a.level(prefs.volume, prefs.ambience * 0.6, prefs.music); }
  place(era) { this.era = era; this.a.ambience(era === 'modern' ? 'storm' : 'dusk'); this.a.music.want(`music_lobby_${era}`, 2.5); }
  play(ev) { if (ev === 'crate_open') this.a.duck(0.8); this.a.play(ev); }
  station(k) { this.play(k ? STATION[k] || 'ui_page' : 'ui_back'); }
  leave() { this.a.music.want(null, 0.9); this.play('ui_deploy'); }
  /** Each frame: where the ear is. */
  hear(cam) {
    const A = this.a, L = A.listener; if (A.ctx?.state !== 'running') return; L.pos.copy(cam.position); L.right.set(1, 0, 0).applyQuaternion(cam.quaternion); const put = (ev, at) => A.loop(ev, ev, { at, d: at.distanceTo(cam.position), vol: this.by });
    put('camp_fire', FIRE); put('camp_talk', TALK); if (this.era === 'modern') put('camp_rain', cam.position); A.sweep();
  }
}
