import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Air } from './look.js';

// Keys and mouse, and the last pass of the picture. Both the Depot and the war mode use them.

const KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];

/** Keys, buttons and a pointer that cannot leave the window. */
export class Input {
  constructor(dom) {
    this.keys = new Set(); this.pressed = new Set(); this.fire = this.aim = this.tap = false; this.button = 0; this.x = innerWidth / 2; this.y = innerHeight / 2; this.zoom = 0; this.moved = 0; this.slot = -1; this.active = false; this.speed = 1; this.pad = localStorage.getItem('input.pad') === '1'; this.hunch = 0; this.auto = localStorage.getItem('input.auto') !== '0'; this.mice = 0; this.mouseT = this.runT = 0; this.run = 400; this.drag = 0; this.finger = localStorage.getItem('input.finger') === '1'; this.soft = this.notch = this.since = 0; this.latched = false;
    addEventListener('keydown', (e) => { if (!this.active) return; if (['Space', 'Tab', 'AltLeft', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); this.keys.add(e.code); if (e.repeat) return; if (e.code === 'KeyP') this.setPad(!this.pad); if (this.pad && e.code === 'Space') { this.fire = this.tap = true; this.button = 0; return; } this.pressed.add(e.code); const i = KEYS.indexOf(e.code); if (i >= 0) this.slot = i; });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (this.pad && e.code === 'Space') this.fire = false; }); // While playing, the mouse is captured and the crosshair moves on its own, so it can never leave the window.
    const keep = (v, a, b) => Math.min(b, Math.max(a, v)), move = (e) => { if (this.pad) this.watch(e); if (this.locked) { this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); const g = this.speed * (this.pad ? 1.35 * this.most(e) : 1); this.x = keep(this.x + keep(e.movementX, -400, 400) * g, 2, innerWidth - 2); this.y = keep(this.y + keep(e.movementY, -400, 400) * g, 2, innerHeight - 2); } else { this.moved += Math.abs(e.movementX) + Math.abs(e.movementY); this.x = e.clientX; this.y = e.clientY; } };
    this.dom = dom; this.away = false; addEventListener('mousemove', (e) => { this.away = false; move(e); });
    document.documentElement.addEventListener('mouseleave', () => { if (!this.locked) { this.away = true; clearTimeout(this.retry); } });      // heading for the tabs: stop asking for the mouse
    dom.addEventListener('mousedown', (e) => { if (!this.active) return; this.away = false; if (!this.locked) { this.capture(); this.x = e.clientX; this.y = e.clientY; } this.tap = true; this.button = e.button; this.drag = 0; if (e.button === 1) this.mouse(1); if (e.button === 0) this.fire = true; if (e.button === 2) { if (this.pad) this.aim = !this.aim; else if (this.latched) { this.latched = false; this.since = -1e9; } else { this.aim = true; this.since = performance.now(); } } });
    addEventListener('mouseup', (e) => { if (e.button > 2) this.mouse(3); if (e.button === 0) this.fire = false; if (e.button === 2 && !this.pad) { if (this.aim && this.since > 0 && (this.finger || performance.now() - this.since < 280)) this.latched = true; this.aim = false; } });
    addEventListener('contextmenu', (e) => e.preventDefault()); 
    // Scrolling moves the camera: a notch of a wheel is one step, two fingers or a pinch are smooth. The page itself must not scroll, zoom or go back.
    addEventListener('wheel', (e) => { if (!this.active) return; e.preventDefault(); this.feel(e); const y = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1); this.zoom += e.ctrlKey ? keep(y * 0.012, -0.3, 0.3) : keep(y * 0.0011, -0.12, 0.12); if (e.deltaMode === 0 && ((e.ctrlKey && !this.keys.has('ControlLeft')) || (e.deltaX && e.deltaY) || Math.abs(y) < 12) && ++this.hunch === 8 && !this.pad) dispatchEvent(new Event('maybepad')); if (this.pad && !e.ctrlKey) { if (e.deltaMode === 1 || (!e.deltaX && Math.abs(e.deltaY) >= 60 && e.wheelDeltaY % 120 === 0)) this.mouse(1); else this.mice = Math.max(0, this.mice - 0.5); } }, { passive: false });
    let was = 1; addEventListener('gesturestart', (e) => { if (this.active) { e.preventDefault(); was = e.scale; } }); addEventListener('gesturechange', (e) => { if (this.active) { e.preventDefault(); this.zoom -= (e.scale - was) * 0.8; was = e.scale; } });
  }
  /**
   * The help of the touchpad controls is not for people with a mouse. A page cannot ask which one you have, but a mouse gives itself away:
   * a wheel that clicks, side buttons, long moves with a button held down. After a few of those the mouse controls are back. And for whatever
   * slips through: with the touchpad controls the pointer is never faster than a finger.
   */
  mouse(n) { if (!this.pad || !this.active) return; const t = performance.now() / 1000; this.mice = Math.max(0, this.mice - (t - this.mouseT) / 25) + n; this.mouseT = t; if (this.mice > 2.5) { this.mice = 0; this.setPad(false); dispatchEvent(new Event('amouse')); } }
  /**
   * On a touchpad you cannot hold the right button and shoot, so there the sights stay up after you let go, until you press again or run.
   * A short press does the same for everybody. Two fingers scroll in small, uneven steps, a wheel in steps of 120: that tells them apart.
   */
  get sights() { return this.aim || this.latched; }
  feel(e) {
    const wheel = e.deltaMode === 1 || (!e.deltaX && Math.abs(e.deltaY) >= 60 && e.wheelDeltaY % 120 === 0), soft = !wheel && e.deltaMode === 0 && (e.deltaX || Math.abs(e.deltaY) < 40 || e.deltaY % 1);
    if (wheel) { this.notch++; this.soft = 0; } else if (soft) { this.soft++; this.notch = 0; } const f = this.soft > 5 ? true : this.notch > 3 ? false : this.finger; if (f !== this.finger) { this.finger = f; try { localStorage.setItem('input.finger', f ? '1' : '0'); } catch { /* private window */ } }
  }
  watch(e) { if (e.buttons & 1) { this.drag += Math.abs(e.movementX) + Math.abs(e.movementY); if (this.drag > 700) { this.drag = 0; this.mouse(1); } } else this.drag = 0; }
  most(e) { const t = performance.now() / 1000, l = Math.hypot(e.movementX, e.movementY) * this.speed * 1.35, cap = innerHeight * 2.6; this.run = Math.min(cap * 0.12, this.run + (t - this.runT) * cap); this.runT = t; const k = l > this.run ? this.run / l : 1; this.run -= l * k; return k; }
  setAuto(v) { this.auto = v; try { localStorage.setItem('input.auto', v ? '1' : '0'); } catch { /* private window */ } dispatchEvent(new Event('auto')); }
  /** Touchpad controls on or off; remembered. */
  setPad(v) { if (v === this.pad) return; this.pad = v; this.aim = this.fire = this.latched = false; try { localStorage.setItem('input.pad', v ? '1' : '0'); } catch { /* private window */ } dispatchEvent(new Event('pad')); }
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
  release() { this.keys.clear(); this.fire = this.aim = this.latched = false; }
  flush() { this.pressed.clear(); this.zoom = this.moved = 0; this.slot = -1; this.tap = false; }              // tap: a click shorter than one frame still counts
}

/** Runs the Air shader on the finished picture. It needs the depth that was drawn with it, which lives on whichever buffer is being read. */
export class AirPass extends ShaderPass {
  constructor(camera) { super({ uniforms: {}, vertexShader: Air.vertexShader, fragmentShader: Air.fragmentShader }); this.uniforms = this.material.uniforms = Air.uniforms; this.camera = camera; }
  render(renderer, write, read) { const U = Air.uniforms, C = this.camera; U.tDepth.value = read.depthTexture; U.inv.value.multiplyMatrices(C.matrixWorld, C.projectionMatrixInverse); U.cam.value.copy(C.position); U.aspect.value = C.aspect; super.render(renderer, write, read); }
}

