import { ShaderChunk } from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * How good the picture is and how often it is drawn. Both are chosen by the player and kept for the next visit, the same for the
 * Depot and the war. pixels: the most that are worked out, whatever the screen has; samples: how smooth edges are; shadow: size of the
 * sun's shadow picture; every: drawn anew on each frame, or on every second one.
 */
export const LOOKS = {
  low: { pixels: 0.95e6, samples: 2, shadow: 2048, every: 2 },
  medium: { pixels: 1.45e6, samples: 2, shadow: 4096, every: 1 },
  high: { pixels: 1.9e6, samples: 4, shadow: 4096, every: 1 },
};
// A light that is out, too far away or behind something adds nothing, but was still worked out in full for every pixel.
ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) RE_Direct( directLight,');

const KEY = 'nml-picture', RATES = [30, 60, 120, 0];

/** Graphics built into the processor share its heat and its memory: they start on medium. */
const guess = (renderer) => {
  let name = ''; try { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* it does not say */ }
  if (/SwiftShader|Basic Render|HD Graphics/i.test(name)) return 'low';
  return /Intel|Iris|UHD|Mali|Adreno|PowerVR|Vega|Radeon\(TM\) (Graphics|\d{3}M)|Radeon Graphics/i.test(name) && !/RTX|GTX|Arc\(TM\) [AB]\d{3}/i.test(name) ? 'medium' : 'high';
};

export class Picture {
  constructor(renderer) {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first visit, or a private window */ }
    this.look = LOOKS[o.look] ? o.look : 'auto'; this.rate = RATES.includes(o.rate) ? o.rate : 60; this.own = guess(renderer); this.hz = 60; this.gaps = []; this.seen = this.drew = 0; this.step = 1 / 60;
  }
  get level() { return LOOKS[this.look] || LOOKS[this.own]; }
  set(o) { Object.assign(this, o); try { localStorage.setItem(KEY, JSON.stringify({ look: this.look, rate: this.rate })); } catch { /* private window: until the tab closes */ } this.changed?.(); }
  /**
   * Is it time to draw? The screen asks far more often than anybody can see, 120 or 240 times a second, and a graphics card that answers
   * every time never rests. Frames are only left out in a steady beat, every second or every third one, or movement would stutter.
   */
  due(now, most = 1e9) {
    const d = now - this.seen; this.seen = now; if (d > 2 && d < 100) { this.gaps.push(d); if (this.gaps.length >= 40) { this.hz = 1000 / this.gaps.sort((a, b) => a - b)[8]; this.gaps.length = 0; } }
    const beat = Math.max(1, Math.floor(this.hz / Math.min(this.rate || 1e9, most) + 0.35)); this.step = beat / this.hz; if (now - this.drew < ((beat - 0.5) * 1000) / this.hz) return false; this.drew = now; return true;
  }
  /** The two rows of buttons for a menu. */
  rows() {
    const row = (name, list, get, put) => {
      const d = document.createElement('div'); d.className = 'padswitch'; d.setAttribute('role', 'radiogroup'); d.setAttribute('aria-label', name);
      const all = list.map(([t, v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('role', 'radio'); b.onclick = () => { put(v); show(); }; b.v = v; return b; }), show = () => all.forEach((b) => { b.setAttribute('aria-checked', String(b.v === get())); b.classList.toggle('on', b.v === get()); }); show(); d.append(...all); return d;
    };
    return [row('Graphics', [['Automatic', 'auto'], ['Low', 'low'], ['Medium', 'medium'], ['High', 'high']], () => this.look, (look) => this.set({ look })), row('Frames per second', [['30', 30], ['60', 60], ['120', 120], ['No limit', 0]], () => this.rate, (rate) => this.set({ rate }))];
  }
}

/** The glow round bright things. It is blurred anyway, so half the size each way looks the same and costs a third. */
export class Glow extends UnrealBloomPass { setSize(w, h) { super.setSize(Math.round(w / 2), Math.round(h / 2)); } }

/** Changes how smooth the edges are while the game runs. */
export const sharpen = (composer, samples) => { const t = composer.renderTarget2; if (t.samples !== samples) { t.samples = samples; t.dispose(); } };
