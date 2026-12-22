import { V } from '../math.js';
import { PITCH, FOV, RIGHT, UPWARD } from '../player.js';
import { Hands } from './hands.js';

// Everybody who is not a bot and does not sit at this computer. The war treats them like you: their own body, guns, squad, wounds and
// messages. What they press comes from a script today and from the network tomorrow.

/** Answers like the keyboard and mouse do. */
export class Keys {
  constructor() { this.keys = new Set(); this.pressed = new Set(); this.fire = this.aim = this.tap = this.pad = false; this.button = 0; this.slot = -1; }
  get sights() { return this.aim; }
  press(c) { this.pressed.add(c); }
  held(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  release() { this.keys.clear(); this.fire = this.aim = false; }
  flush() { this.pressed.clear(); this.slot = -1; this.tap = false; }
}

/** Everything their screen and speakers should do, written down in order: ['hud', 'note', 'Flag taken', '+200']. */
const post = (mail, kind) => new Proxy({}, { get: (_, name) => (...a) => { mail.push([kind, name, ...a]); if (mail.length > 300) mail.shift(); } });

export class Guest {
  constructor(world, name, fighter) {
    this.name = name; this.s = null; this.f = fighter; this.hands = new Hands(world, fighter); this.input = new Keys(); this.mail = []; this.hud = post(this.mail, 'hud'); this.audio = post(this.mail, 'audio');
    this.tally = {}; this.deeds = {}; this.dead = this.gone = this.wait = 0; this.death = this.lastBy = null; this.lastGun = ''; this.calling = false; this.view = V(); this.feed = this.settle = null; this.off = 76; this.aspect = 16 / 9;
    fighter.onHurt = (n, dir) => { this.hud.hurt(dir, n); this.audio.play('hurt'); if (this.s) this.s.hot = this.s.match.now; };
  }
  /** On their screen, or right next to them. */
  sees(p) {
    const x = p.x - this.view.x, z = p.z - this.view.z; if (Math.hypot(x, z) < 16) return true; const h = this.off * Math.tan((FOV * Math.PI) / 360);
    return Math.abs(x * RIGHT.x + z * RIGHT.z) < h * this.aspect && Math.abs(x * UPWARD.x + z * UPWARD.z) < h / Math.sin(PITCH);
  }
  /** Where they point: at somebody, or at a place. */
  point(at, target = null, mark = null) { const h = this.hands; h.cursor.copy(at); h.ground.copy(at); h.sky.copy(at); h.target = target; h.mark = mark; }
  update(dt, war) { const h = this.hands, v = this.s.ride; h.shoot = this.input.fire; this.feed?.(dt); h.act(dt, this.input, war); this.off = v?.K.air && !v.K.chute ? 112 : 76; this.view.copy(this.s.ride ? this.s.pos : this.f.pos); this.settle?.(dt); }
}
