import { V, clamp, wrap } from '../math.js';
import { ARMS } from './arms.js';
import { Arm, Motor } from './motor.js';

// A field howitzer somebody can sit down at (see operation.js). It drives nowhere: the gunner looks down from above, clicks, and the shell
// lands there (mortar.js). Bullets and splinters hit the gunner, never the gun: a gun is broken by a charge or by heavy shells.
const PIT = { id: 'howitzer', name: 'Howitzer', about: 'Field gun', team: 0, still: true, pit: true, hp: 200, wide: 1.15, long: 1.8, tall: 1.4, weight: 80, face: [0.6, 1, 1.3], back_in: 9, mortar: { arm: 'field105', at: [0, 2.5, -2.3] }, seats: [{ name: 'Gunner', role: 'gun', sit: true, at: V(-0.62, 0.12, 1.25), mount: V(-0.3, 1, 0.45) }] };

export class Howitzer extends Motor {
  constructor(fleet, i) { super(fleet, PIT, i); this.home = -1; this.mortar = new Arm(ARMS[PIT.mortar.arm]); this.still = true; this.pad = { x: 0, z: 0, yaw: 0 }; this.i = i; }
  get parked() { return false; }
  get sound() { return true; }
  get op() { return this.M.rules?.op; }
  arrive() { super.arrive(); this.still = true; this.mortar.fill(); }
  room(s) { return this.live && !!this.op?.mans(this.i, s.team) && !this.crew[0]?.human; }
  hurt(n, by, cause) {
    const s = this.crew[0]; if (!this.live || !s || !(n > 0)) return; this.hp -= n; this.hot = this.M.now; this.fleet.on.dent?.(this, n, by); if (this.hp > 0) return; this.hp = this.K.hp;
    if (by && by.team !== s.team && by.human) this.M.did?.(by, 'dent', 0.2, cause); this.drop(s); s.hp = -100; this.M.kill(s, by, { ...(cause || { id: this.K.id }), zone: 'blast', crew: this.K.id });
  }
  update(dt) {
    if (this.state !== 'ready') return; const s = this.crew[0], R = this.mortar, T = this.mortarAt; this.t += dt; this.v = 0; this.still = true; R.update(dt); if (s && !this.op?.mans(this.i, s.team)) this.out(s);
    if (T) { const w = clamp(wrap(Math.atan2(-(T.x - this.pos.x), -(T.z - this.pos.z)) - this.yaw), -1.6 * dt, 1.6 * dt); if (!s?.alive) this.mortarAt = null; else if (Math.abs(w) > 0.004) this.yaw = wrap(this.yaw + w); else if (R.ready) { this.mortarAt = null; this.lob(s, R, T); const o = this.op.o; o.shot[this.i]++; } }
    if (this.hp < this.K.hp && this.M.now - this.hot > 6) this.hp = Math.min(this.K.hp, this.hp + 20 * dt); this.place(); this.carry();
  }
}
