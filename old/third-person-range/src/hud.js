import * as THREE from 'three';
import { V, clamp } from './math.js';

const $ = (s) => document.querySelector(s);
const ZONE = { head: 'Head', bull: 'Bullseye', body: 'Body', stand: 'Stand', direct: 'Direct hit', blast: 'Blast' };

export class HUD {
  constructor(guns) {
    this.el = { cross: $('#cross'), hit: $('#hit'), name: $('#w-name'), cls: $('#w-cls'), ammo: $('#ammo'), mag: $('#mag'), rack: $('#rack'), range: $('#range'), zone: $('#zone'), dmg: $('#dmg'), dps: $('#dps'), acc: $('#acc'), scope: $('#scope'), nums: $('#nums'), slow: $('#slow') };
    this.ticks = [...this.el.cross.querySelectorAll('i')]; this.nums = []; this.log = []; this.slots = [];
    const keys = '1234567890-='.split('');
    guns.forEach((g, i) => { const d = document.createElement('div'); d.className = 'slot'; d.innerHTML = `<kbd>${keys[i]}</kbd>`; d.append(g.icon); this.el.rack.append(d); this.slots.push(d); });
    this.rackT = 0; this.hitT = 0;
  }
  weapon(p) { const D = p.def; this.el.name.textContent = D.name; this.el.cls.textContent = D.cls; this.slots.forEach((s, i) => s.classList.toggle('on', i === p.idx)); this.rackT = 2.6; }

  hit(pos, amount, zone, floored) {
    const crit = zone === 'head' || zone === 'bull' || zone === 'direct'; this.hitT = 0.2; this.el.hit.className = floored ? 'floor' : crit ? 'crit' : '';
    this.el.zone.textContent = ZONE[zone]; this.log.push({ t: performance.now(), amount });
    // Pellets landing together read as one number.
    const last = this.nums[this.nums.length - 1];
    if (last && last.t < 0.06 && last.n < 12) { last.amount += amount; last.n++; last.crit = last.crit || crit; last.el.textContent = last.amount; last.el.className = last.crit ? 'crit' : ''; this.el.dmg.textContent = last.amount; return; }
    const el = document.createElement('b'); el.textContent = amount; el.className = crit ? 'crit' : ''; this.el.nums.append(el); this.el.dmg.textContent = amount;
    this.nums.push({ el, p: pos.clone().add(V((Math.random() - 0.5) * 0.3, 0.12, 0)), t: 0, amount, n: 1, crit, x0: (this.side = -(this.side || 1)) * (14 + Math.random() * 44), dx: this.side * (20 + Math.random() * 30) });
  }

  update(dt, p, cam, w, h) {
    const E = this.el, spread = Math.tan((p.spreadDeg() * Math.PI) / 180) / Math.tan((cam.fov * Math.PI) / 360) * (h / 2), gap = clamp(spread, 3, 160);
    const away = p.sprintW > 0.4 || p.look.on || !!p.swap; E.cross.style.opacity = p.scopedNow || away ? 0 : 1;
    const [a, b, c, d] = this.ticks; a.style.transform = `translate(-50%,${-gap - 10}px)`; b.style.transform = `translate(-50%,${gap}px)`; c.style.transform = `translate(${-gap - 10}px,-50%)`; d.style.transform = `translate(${gap}px,-50%)`;
    E.scope.style.display = p.scopedNow ? 'block' : 'none';
    this.hitT = Math.max(0, this.hitT - dt); E.hit.style.opacity = this.hitT / 0.2; E.hit.style.transform = `translate(-50%,-50%) scale(${1 + this.hitT * 1.6})`;
    E.ammo.textContent = p.gun.ammo; E.mag.textContent = p.reloading ? 'Reloading' : `/ ${p.def.mag}`; E.ammo.classList.toggle('low', p.gun.ammo <= p.def.mag * 0.25);
    this.rackT -= dt; E.rack.style.opacity = this.rackT > 0 ? 1 : 0.32;
    const now = performance.now(); this.log = this.log.filter((l) => now - l.t < 3000);
    const span = this.log.length ? Math.max(1, (now - this.log[0].t) / 1000) : 1; E.dps.textContent = Math.round(this.log.reduce((s, l) => s + l.amount, 0) / span);
    E.acc.textContent = p.stats.shots ? `${Math.min(100, Math.round((p.stats.hits / p.stats.shots) * 100))}%` : '–';
    E.range.textContent = `${Math.round(p.pos.distanceTo(p.world.dummy.group.position))} m`;
    const v = V();
    this.nums = this.nums.filter((n) => {
      n.t += dt; if (n.t > 0.85) { n.el.remove(); return false; }
      v.copy(n.p).project(cam); const k = n.t / 0.85;
      n.el.style.transform = `translate(-50%,-50%) translate(${(v.x * 0.5 + 0.5) * w + n.x0 + n.dx * k}px,${(-v.y * 0.5 + 0.5) * h - 70 * (1 - (1 - k) ** 2)}px) scale(${n.t < 0.08 ? 1.5 - n.t * 6 : 1})`;
      n.el.style.opacity = v.z > 1 ? 0 : 1 - Math.max(0, k - 0.55) / 0.45; return true;
    });
  }
}

/** White side-on silhouettes for the weapon rack, rendered from the real models. */
export function makeIcons(renderer, guns) {
  const W = 220, H = 72, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), s = new THREE.Scene(), cam = new THREE.OrthographicCamera(), px = new Uint8Array(W * H * 4);
  s.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const g of guns) {
    const o = g.group; o.visible = true; s.add(o); o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()), z = b.getSize(V()), hw = Math.max((z.z / 2) * 1.06, (z.y / 2) * (W / H) * 1.1);
    cam.left = -hw; cam.right = hw; cam.top = (hw * H) / W; cam.bottom = -cam.top; cam.near = 0.1; cam.far = 10; cam.position.set(5, c.y, c.z); cam.lookAt(0, c.y, c.z); cam.updateProjectionMatrix();
    renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(s, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let i = 0; i < W * 4; i++) im.data[y * W * 4 + i] = px[(H - 1 - y) * W * 4 + i];
    x.putImageData(im, 0, 0); g.icon = cv; s.remove(o);
  }
  rt.dispose();
}
