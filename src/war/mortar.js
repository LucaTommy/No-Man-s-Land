import * as THREE from 'three';
import { V, clamp } from '../math.js';
import { terrain } from '../ground.js';
import { HX, HZ } from './land.js';
import { ARMS } from './arms.js';
import { onSea } from './ride.js';

// Aiming the ship's mortar. G lifts the camera until you see as far as the bomb flies, and the pointer reaches every spot in range without
// scrolling a map: the further you point from the middle, the further the view slides. Click to fire and stay up there to watch it land.
// G, the right button or the throttle brings you back to the bridge.

const { range: [NEAR, FAR], blast: [R] } = ARMS.mortar81, READY = '#fff2d6', WAIT = '#ff6a4a', SHELL = '#f2a51d', DASHES = 40;

export class MortarSight {
  constructor(scene, player, hud) {
    Object.assign(this, { player, hud, ship: null, at: V() }); this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g);
    const paint = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false }), flat = (geo, m) => { const o = new THREE.Mesh(geo.rotateX(-Math.PI / 2), m); o.renderOrder = 20; o.frustumCulled = false; this.g.add(o); return o; };
    this.ink = paint(READY, 0.95); this.ring = flat(new THREE.RingGeometry(R - 0.7, R, 48), this.ink); this.dot = flat(new THREE.CircleGeometry(0.9, 16), this.ink);
    this.edge = flat(new THREE.RingGeometry(FAR - 1, FAR, 160), paint(READY, 0.4)); this.shell = flat(new THREE.RingGeometry(R - 1, R, 48), paint(SHELL, 1));
    this.line = new THREE.InstancedMesh(new THREE.CircleGeometry(0.55, 8).rotateX(-Math.PI / 2), paint(READY, 0.6), DASHES); this.line.renderOrder = 20; this.line.frustumCulled = false; this.g.add(this.line); this.m = new THREE.Matrix4();
  }
  get on() { return !!this.ship; }
  /** G on the bridge. */
  toggle(ship) {
    if (this.on) return this.close(); const M = ship.mortar, no = !M.ammo && !M.left ? 'No bombs left' : !ship.still ? 'Stop the ship first' : ''; if (no) return this.hud.note('Mortar', no, 2);
    this.ship = ship; this.player.spy = { reach: FAR, rim: [250, 560], zoom: 0.6 }; this.hud.note('Mortar', 'Click where the bomb should land. Wheel: closer or further. G: back to the bridge', 5);
  }
  close() { this.ship = null; this.player.spy = null; this.g.visible = false; }

  /** After the hands have moved, so it knows where the pointer is now. ride.js keeps the guns quiet meanwhile. `away`: you are doing something else. */
  update(input, s, away) {
    const v = this.ship; if (!v) return; const go = ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].some((k) => input.held(k) || input.hit(k)), back = input.tap && input.button === 2; if (back) input.tap = input.aim = false;
    if (away || back || go || !s.alive || s.ride !== v || v.driver !== s || !v.live || !v.still) { this.close(); return; }
    const p = this.at.copy(this.player.ground); onSea(p, this.player.camera); let dx = p.x - v.pos.x, dz = p.z - v.pos.z; const l = Math.hypot(dx, dz) || 1, k = clamp(l, NEAR + 5, FAR - 5) / l; dx *= k; dz *= k;
    p.x = clamp(v.pos.x + dx, 2 - HX, HX - 2); p.z = clamp(v.pos.z + dz, 2 - HZ, HZ - 2); p.y = Math.max(0.3, terrain.at(p.x, p.z) + 0.4);
    const M = v.mortar; if (input.tap && input.button === 0) { if (M.ready) v.mortarAt = { x: p.x, z: p.z }; else this.hud.note('Mortar', M.ammo || M.left ? `Loading, ${Math.ceil(M.load)} s` : 'No bombs left', 1.5); } input.tap = input.fire = false;
    this.draw(v, p, M.ready);
  }
  draw(v, p, ready) {
    this.g.visible = true; this.ink.color.set(ready ? READY : WAIT); this.ring.position.copy(p); this.dot.position.copy(p); this.edge.position.set(v.pos.x, 0.5, v.pos.z);
    for (let i = 0; i < DASHES; i++) { const k = (i + 1) / (DASHES + 1); this.line.setMatrixAt(i, this.m.makeTranslation(v.pos.x + (p.x - v.pos.x) * k, 0.6 + (p.y - 0.6) * k, v.pos.z + (p.z - v.pos.z) * k)); } this.line.instanceMatrix.needsUpdate = true;
    // A bomb in the air: a ring that closes on the spot it will hit, until it does.
    const B = v.bomb, left = B ? 1 - (v.M.now - B.t) / B.T : 0; this.shell.visible = left > 0; if (left > 0) { this.shell.position.set(B.x, Math.max(0.3, terrain.at(B.x, B.z) + 0.4), B.z); this.shell.scale.setScalar(1 + left * 2.5); }
  }
}
