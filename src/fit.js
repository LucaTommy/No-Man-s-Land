// The interface is drawn for a window of 1440 × 810. On a phone it shrinks, on a big screen it grows: --u is how much, and CSS does the rest.
let u = 1;
const fit = () => { u = Math.min(2.6, Math.max(0.66, Math.min(innerWidth / 1440, innerHeight / 810))) || 1; document.documentElement?.style?.setProperty('--u', u.toFixed(3)); };
fit(); addEventListener('resize', fit);
export const unit = () => u;

/** Keeps the game smooth: the picture gets a little less sharp when frames come too slowly, and sharp again once there is room. */
export class Pace {
  constructor(low = 0.6, step = 0.9) { this.low = low; this.step = step; this.value = 1; this.times = []; this.good = 0; this.wait = 8; this.up = false; this.from = 0; this.rest = 0; }
  /** `goal`: how long a frame should take. */
  note(real, goal = 0) {
    this.times.push(real); if (this.times.length < 60) return; const mid = this.times.sort((a, b) => a - b)[30]; this.times.length = 0;
    if (this.rest > 0) { this.rest--; return; }
    if (mid > Math.max(1 / 52, goal * 1.2)) {
      // Three steps down and no faster: something else sets the speed, like a laptop saving its battery. Then a blurred picture is no use.
      if (this.value === 1) this.from = mid; else if (this.value < this.step ** 2.5 && this.from && mid > this.from * 0.93) { this.value = 1; this.rest = 60; this.good = 0; this.up = false; return; }
      if (this.up) this.wait = Math.min(64, this.wait * 2); this.up = false; this.good = 0; this.value = Math.max(this.low, this.value * this.step); }      // the last step up was too much: wait longer before trying again
    else if (this.value < 1 && ++this.good >= this.wait) { this.good = 0; this.up = true; this.value = Math.min(1, this.value / this.step); }
  }
}
