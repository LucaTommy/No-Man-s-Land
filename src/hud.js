import * as THREE from 'three';
import { V, clamp, clamp01 } from './math.js';
import { THROWABLES } from './combat.js';
import { DIST } from './player.js';

const $ = (s) => document.querySelector(s);
const make = (cls, parent, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.append(d); return d; };

export class HUD {
  constructor(guns) {
    this.el = Object.fromEntries(['cross', 'hit', 'ammo', 'mag', 'rack', 'nums', 'tags', 'blocked', 'hp', 'bag', 'wave', 'left', 'kills', 'banner', 'sub', 'hurt', 'white', 'slow', 'think'].map((k) => [k, $(`#${k}`)]));
    this.el.name = $('#w-name'); this.el.cls = $('#w-cls'); this.el.hpbar = $('#hpbar i'); this.ticks = [...this.el.cross.querySelectorAll('i')]; this.nums = []; this.slots = []; this.tags = new Map(); this.dirs = [];
    guns.forEach((g, i) => { const d = make('slot', this.el.rack, `<kbd>${'1234567890-='[i]}</kbd>`); d.append(g.icon); this.slots.push(d); });
    this.bag = Object.entries(THROWABLES).map(([k, T]) => [k, make('item', this.el.bag, `<img alt="${T.name}"><b></b>`)]);
    this.rackT = 0; this.hitT = 0; this.bannerT = 0; this.whiteT = 0; this.v = V();
  }
  setItemIcons(urls) { for (const [k, el] of this.bag) el.querySelector('img').src = urls[k]; }
  weapon(f) { const D = f.def; this.el.name.textContent = D.name; this.el.cls.textContent = D.cls; this.slots.forEach((s, i) => s.classList.toggle('on', i === f.idx)); this.rackT = 2.6; }
  banner(text, sub = '', time = 2.4) { this.el.banner.textContent = text; this.el.sub.textContent = sub; this.bannerT = time; }
  stun(s) { this.whiteT = Math.min(1, s / 2.4); }
  hurt(dir, n) { const d = make('dir', this.el.hurt); this.dirs.push({ d, a: Math.atan2(-dir.x, -dir.z), t: 0.9 }); if (this.dirs.length > 5) this.dirs.shift().d.remove(); d.style.setProperty('--s', clamp(0.6 + n / 30, 0.6, 1.4)); }

  hit(pos, amount, zone, killed) {
    const crit = zone === 'head'; this.hitT = 0.2; this.el.hit.className = killed ? 'floor' : crit ? 'crit' : ''; amount = Math.round(amount);
    const last = this.nums[this.nums.length - 1];                              // pellets landing together read as one number
    if (last && last.t < 0.06 && last.n < 12) { last.amount += amount; last.n++; last.crit = last.crit || crit; last.el.textContent = last.amount; last.el.className = last.crit ? 'crit' : ''; return; }
    if (zone === 'fire') { const f = this.nums.find((n) => n.fire && n.t < 0.5 && n.p.distanceTo(pos) < 1.2); if (f) { f.amount += amount; f.t = 0.1; f.el.textContent = f.amount; return; } }
    const el = document.createElement('b'); el.textContent = amount; el.className = crit ? 'crit' : ''; this.el.nums.append(el); this.side = -(this.side || 1);
    this.nums.push({ el, p: pos.clone(), t: 0, amount, n: 1, crit, fire: zone === 'fire', x0: this.side * (10 + Math.random() * 18), dx: this.side * (12 + Math.random() * 18) });
  }

  /** World point to pixels; `z` > 0 when off screen. */
  px(p, cam, w, h) { const v = this.v.copy(p).project(cam); return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, off: Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.95 }; }

  update(dt, pl, game, cam, w, h, input) {
    const E = this.el, f = pl.f, cx = input.x, cy = input.y, perM = h / (2 * DIST * Math.tan((cam.fov * Math.PI) / 360));
    const reach = Math.hypot(pl.cursor.x - f.pos.x, pl.cursor.z - f.pos.z), gap = clamp(Math.tan((f.spreadDeg() * Math.PI) / 180) * reach * perM, 4, 120);
    E.cross.style.transform = E.hit.style.transform = `translate(${cx}px,${cy}px)`; E.cross.style.opacity = f.dead || pl.holding ? 0 : f.sprintW > 0.4 || f.swap ? 0.45 : 1; E.cross.classList.toggle('on', !!pl.target);
    const [a, b, c, d] = this.ticks; a.style.transform = `translate(-50%,${-gap - 9}px)`; b.style.transform = `translate(-50%,${gap}px)`; c.style.transform = `translate(${-gap - 9}px,-50%)`; d.style.transform = `translate(${gap}px,-50%)`;
    this.hitT = Math.max(0, this.hitT - dt); E.hit.style.opacity = this.hitT / 0.2;
    if (pl.blockedAt && !f.sprinting) { const q = this.px(pl.blockedAt, cam, w, h); E.blocked.style.transform = `translate(${q.x}px,${q.y}px)`; E.blocked.style.opacity = 1; } else E.blocked.style.opacity = 0;

    E.ammo.textContent = f.gun.ammo; E.mag.textContent = f.reloading ? 'Reloading' : Number.isFinite(f.gun.reserve) ? `/ ${f.gun.reserve} spare` : `/ ${f.def.mag}`; E.ammo.classList.toggle('low', f.gun.ammo <= f.def.mag * 0.25);
    const hp = clamp01(f.hp / f.max); E.hp.textContent = Math.ceil(f.hp); E.hpbar.style.transform = `scaleX(${hp})`; E.hp.classList.toggle('low', hp < 0.35); E.hurt.style.setProperty('--low', f.dead ? 1 : clamp01((0.45 - hp) * 2));
    for (const [k, el] of this.bag) { el.lastChild.textContent = pl.bag[k]; el.classList.toggle('on', k === pl.throwable); el.classList.toggle('none', !pl.bag[k]); }
    E.wave.textContent = game.wave; E.left.textContent = game.squad.alive.length + game.queue.length; E.kills.textContent = game.kills;
    this.rackT -= dt; E.rack.style.opacity = this.rackT > 0 ? 1 : 0.4; this.bannerT -= dt; E.banner.parentNode.style.opacity = clamp01(this.bannerT * 2.5);
    this.whiteT = Math.max(0, this.whiteT - dt * 0.8); E.white.style.opacity = this.whiteT * 0.8;
    const me = this.px(f.chest, cam, w, h);
    this.dirs = this.dirs.filter((o) => { o.t -= dt; if (o.t <= 0) { o.d.remove(); return false; } const sx = (Math.sin(o.a) - Math.cos(o.a)) * Math.SQRT1_2, sy = (Math.sin(o.a) + Math.cos(o.a)) * Math.SQRT1_2 * 0.77; o.d.style.transform = `translate(${me.x}px,${me.y}px) rotate(${Math.atan2(sy, sx)}rad)`; o.d.style.opacity = clamp01(o.t * 2); return true; });

    // Above every enemy: what they shout, how hurt they are, and (with Tab) what they are thinking.
    const seen = new Set(), P = V();
    for (const bot of game.squad.bots) {
      const g = bot.f; if (g.dead) continue; seen.add(g); let t = this.tags.get(g); if (!t) { t = make('tag', E.tags, '<q></q><em></em><s><i></i></s><u></u>'); this.tags.set(g, t); t.parts = t.children; }
      const q = this.px(P.copy(g.head).setY(g.head.y + 0.35), cam, w, h), [say, label, bar, arrow] = t.parts, hurt = g.hp < g.max;
      say.textContent = bot.text; say.style.opacity = !q.off && bot.textT > 0 ? clamp01(bot.textT * 4) : 0; label.textContent = game.think && !q.off ? `${bot.kit.label}: ${bot.label}` : ''; bar.style.opacity = hurt && !q.off ? 1 : 0; bar.firstChild.style.transform = `scaleX(${clamp01(g.hp / g.max)})`;
      arrow.style.opacity = q.off ? 0.85 : 0; let x = q.x, y = q.y;
      if (q.off) { const dx = x - w / 2, dy = y - h / 2, k = Math.min((w / 2 - 26) / Math.abs(dx || 1), (h / 2 - 26) / Math.abs(dy || 1)); x = w / 2 + dx * k; y = h / 2 + dy * k; arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`; }
      t.style.transform = `translate(${x}px,${y}px)`;
    }
    for (const [g, t] of this.tags) if (!seen.has(g)) { t.remove(); this.tags.delete(g); }

    this.nums = this.nums.filter((n) => {
      n.t += dt; if (n.t > 0.85) { n.el.remove(); return false; } const q = this.px(n.p, cam, w, h), k = n.t / 0.85;
      n.el.style.transform = `translate(-50%,-50%) translate(${q.x + n.x0 + n.dx * k}px,${q.y - 24 - 46 * (1 - (1 - k) ** 2)}px) scale(${n.t < 0.08 ? 1.4 - n.t * 5 : 1})`; n.el.style.opacity = 1 - Math.max(0, k - 0.55) / 0.45; return true;
    });
  }
}

const shootTo = (renderer, rt, W, H, scene, cam) => {
  const px = new Uint8Array(W * H * 4); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(null);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'), im = x.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); x.putImageData(im, 0, 0); return cv;
};
/** Side-on silhouettes for the weapon rack and the throwables, rendered from the real models. */
export function makeIcons(renderer, guns, items) {
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(); s.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff }); const out = {};
  const snap = (o, W, H) => {
    const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); o.visible = true; s.add(o); o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()), z = b.getSize(V()), hw = Math.max((z.z / 2) * 1.06, (z.y / 2) * (W / H) * 1.1);
    cam.left = -hw; cam.right = hw; cam.top = (hw * H) / W; cam.bottom = -cam.top; cam.near = 0.1; cam.far = 10; cam.position.set(5, c.y, c.z); cam.lookAt(0, c.y, c.z); cam.updateProjectionMatrix(); const cv = shootTo(renderer, rt, W, H, s, cam); s.remove(o); rt.dispose(); return cv;
  };
  for (const g of guns) g.icon = snap(g.group, 220, 72);
  for (const k in THROWABLES) out[k] = snap(items[THROWABLES[k].model].clone(), 64, 88).toDataURL();
  return out;
}
