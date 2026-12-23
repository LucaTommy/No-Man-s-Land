import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Air } from './look.js';
import { prefs } from './prefs.js';
import { Feel, Proof, Sense, offer } from './pad.js';

// Keys and mouse, and the last pass of the picture. Both the Depot and the war mode use them.

const KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];

/** Keys, buttons and a pointer that cannot leave the window. */
export class Input {
  constructor(dom) {
    this.keys = new Set(); this.pressed = new Set(); this.fire = this.aim = this.tap = false; this.button = 0; this.x = innerWidth / 2; this.y = innerHeight / 2; this.zoom = 0; this.moved = 0; this.slot = -1; this.active = false; this.speed = 1; this.pad = localStorage.getItem('input.pad') === '1'; this.auto = localStorage.getItem('input.auto') !== '0'; this.finger = localStorage.getItem('input.finger') === '1'; this.soft = this.notch = this.since = 0; this.latched = false; this.dx = this.dy = 0; this.arrows = new Set(); this.arrow = null; this.touch = new Feel(); this.proof = new Proof(this); this.sense = new Sense(this); addEventListener('maybepad', () => offer(this));
    addEventListener('keydown', (e) => { if (!this.active) return; if (['Space', 'Tab', 'AltLeft', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (this.pad && e.code.startsWith('Arrow')) { e.preventDefault(); this.arrows.add(e.code); if (!e.repeat) this.arrow = e.code; return; } this.keys.add(e.code); if (e.repeat) return; if (e.code === 'KeyP') this.setPad(!this.pad); if (this.pad && e.code === 'Space') { this.fire = this.tap = true; this.button = 0; return; } this.pressed.add(e.code); const i = KEYS.indexOf(e.code); if (i >= 0) this.slot = i; });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this.arrows.delete(e.code); if (this.pad && e.code === 'Space') this.fire = false; }); // While playing, the mouse is captured and the crosshair moves on its own, so it can never leave the window.
    const keep = (v, a, b) => Math.min(b, Math.max(a, v)), move = (e) => { if (this.pad) { this.proof.move(e, this.walking); if (this.locked) { this.nudge(...this.touch.move(e.movementX, e.movementY, e.timeStamp, innerHeight)); return; } } if (this.locked) { this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); const g = this.speed; this.x = keep(this.x + keep(e.movementX, -400, 400) * g, 2, innerWidth - 2); this.y = keep(this.y + keep(e.movementY, -400, 400) * g, 2, innerHeight - 2); } else { this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.pad) { this.dx += e.clientX - this.x; this.dy += e.clientY - this.y; } this.x = e.clientX; this.y = e.clientY; } };
    document.body.classList.toggle('pad', this.pad); this.dom = dom; this.away = false; addEventListener('mousemove', (e) => { this.away = false; move(e); });
    document.documentElement.addEventListener('mouseleave', () => { if (!this.locked) { this.away = true; clearTimeout(this.retry); } });      // heading for the tabs: stop asking for the mouse
    dom.addEventListener('mousedown', (e) => { if (!this.active) return; this.away = false; if (!this.locked) { this.capture(); this.x = e.clientX; this.y = e.clientY; } this.tap = true; this.button = e.button; if (e.button === 1) this.proof.add(0.5); if (e.button === 0) this.fire = true; if (e.button === 2) { if (this.pad) this.aim = !this.aim; else if (this.latched) { this.latched = false; this.since = -1e9; } else { this.aim = true; this.since = performance.now(); } } });
    addEventListener('mouseup', (e) => { if (e.button > 2) this.proof.add(3); if (e.button === 0) this.fire = false; if (e.button === 2 && !this.pad) { if (this.aim && this.since > 0 && (this.finger || performance.now() - this.since < 280)) this.latched = true; this.aim = false; } });
    addEventListener('contextmenu', (e) => e.preventDefault()); 
    // Scrolling moves the camera: a notch of a wheel is one step, two fingers or a pinch are smooth. The page itself must not scroll, zoom or go back.
    addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.feel(e); const y = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1); this.zoom += e.ctrlKey ? keep(y * 0.012, -0.3, 0.3) : this.pad ? this.touch.scroll(y, e.timeStamp) : keep(y * 0.0011, -0.12, 0.12); if (this.pad) this.proof.wheel(e); }, { passive: false });
    let was = 1; addEventListener('gesturestart', (e) => { if (this.active) { e.preventDefault(); was = e.scale; } }); addEventListener('gesturechange', (e) => { if (this.active) { e.preventDefault(); this.zoom -= (e.scale - was) * 0.8; was = e.scale; } });
  }
  /** Moves the crosshair of the touchpad controls: by a finger, or by the arrow keys. */
  nudge(x, y) { this.dx += x; this.dy += y; this.moved += Math.abs(x) + Math.abs(y); this.x = Math.min(innerWidth - 2, Math.max(2, this.x + x)); this.y = Math.min(innerHeight - 2, Math.max(2, this.y + y)); }
  /** One moment of the arrow keys being held: slowly at first, then quicker. */
  glide(dt) { if (!this.arrows.size || this.busy) { this.ramp = 0; return; } const has = (c) => (this.arrows.has(c) ? 1 : 0), x = has('ArrowRight') - has('ArrowLeft'), y = has('ArrowDown') - has('ArrowUp'), l = Math.hypot(x, y); if (!l) return; this.ramp = Math.min(1, (this.ramp || 0) + dt / 0.6); const s = ((130 + 850 * this.ramp * this.ramp) * (innerHeight / 810) * prefs.touch * dt) / l; this.nudge(x * s, y * s); }
  get walking() { return this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD'); }
  /**
   * On a touchpad you cannot hold the right button and shoot, so there the sights stay up after you let go, until you press again or run.
   * A short press does the same for everybody. Two fingers scroll in small, uneven steps, a wheel in steps of 120: that tells them apart.
   */
  get sights() { return this.aim || this.latched; }
  feel(e) {
    const wheel = e.deltaMode === 1 || (!e.deltaX && Math.abs(e.deltaY) >= 60 && e.wheelDeltaY % 120 === 0), soft = !wheel && e.deltaMode === 0 && (e.deltaX || Math.abs(e.deltaY) < 40 || e.deltaY % 1);
    if (wheel) { this.notch++; this.soft = 0; } else if (soft) { this.soft++; this.notch = 0; } const f = this.soft > 5 ? true : this.notch > 3 ? false : this.finger; if (f !== this.finger) { this.finger = f; try { localStorage.setItem('input.finger', f ? '1' : '0'); } catch { /* private window */ } }
  }
  setAuto(v) { this.auto = v; try { localStorage.setItem('input.auto', v ? '1' : '0'); } catch { /* private window */ } dispatchEvent(new Event('auto')); }
  /** Touchpad controls on or off; remembered. */
  setPad(v) { if (v === this.pad) return; this.pad = v; this.aim = this.fire = this.latched = false; this.arrows.clear(); this.arrow = null; document.body.classList.toggle('pad', v); try { localStorage.setItem('input.pad', v ? '1' : '0'); } catch { /* private window */ } dispatchEvent(new Event('pad')); }
  get locked() { return document.pointerLockElement === this.dom; }
  /** Only hold the mouse while the game is really in front of the player. */
  get present() { return this.active && !this.away && !document.hidden && document.hasFocus(); }
  /** Browsers refuse to capture again for about a second after Esc, so a refusal is retried, unless the player has moved on. */
  async capture(tries = 4) {
    clearTimeout(this.retry); if (this.locked || !this.present) return;
    try { await this.dom.requestPointerLock(); } catch { if (tries > 0) this.retry = setTimeout(() => this.capture(tries - 1), 450); }
    if (this.locked && !this.present) document.exitPointerLock();
  }
  letGo() { clearTimeout(this.retry); if (document.pointerLockElement) document.exitPointerLock(); }
  held(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  release() { this.keys.clear(); this.arrows.clear(); this.arrow = null; this.fire = this.aim = this.latched = false; }
  flush() { this.pressed.clear(); this.zoom = this.moved = this.dx = this.dy = 0; this.busy = false; this.slot = -1; this.tap = false; }              // tap: a click shorter than one frame still counts
}

/** Runs the Air shader on the finished picture. It needs the depth that was drawn with it, which lives on whichever buffer is being read. */
export class AirPass extends ShaderPass {
  constructor(camera) { super({ uniforms: {}, vertexShader: Air.vertexShader, fragmentShader: Air.fragmentShader }); this.uniforms = this.material.uniforms = Air.uniforms; this.camera = camera; }
  render(renderer, write, read) { const U = Air.uniforms, C = this.camera; U.tDepth.value = read.depthTexture; U.inv.value.multiplyMatrices(C.matrixWorld, C.projectionMatrixInverse); U.cam.value.copy(C.position); U.aspect.value = C.aspect; const S = Air.smoke?.(renderer, C, read.depthTexture); U.smokeT.value = S || null; U.smoky.value = S ? 1 : 0; super.render(renderer, write, read); }
}

